import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";
import { openai } from "@/lib/openai";

export const maxDuration = 120;

type ChunkMatch = {
  id: string;
  chapter_id: string | null;
  content_id: string | null;
  source_type: string | null;
  source_name: string | null;
  content_text: string;
  similarity: number;
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      question,
      chapterId,
      contentId,
      maxChunks = 40,
      purpose,
    } = body;

    if (!question) return NextResponse.json({ error: "question is required" }, { status: 400 });
    if (!purpose) return NextResponse.json({ error: "purpose is required" }, { status: 400 });

    /* ------------------------------------------------------------------
       LOAD PROMPT TEMPLATE
    ------------------------------------------------------------------ */
    const { data: template, error: promptErr } = await supabase
      .from("ai_prompt_templates")
      .select("*")
      .eq("purpose_key", purpose)
      .eq("is_active", true)
      .single();

    if (promptErr || !template) {
      return NextResponse.json(
        { error: `No active prompt found for purpose_key = ${purpose}` },
        { status: 400 }
      );
    }

    const systemPrompt = template.system_prompt;
    const baseUserPrompt = template.user_prompt ?? "";

    /* ------------------------------------------------------------------
       EMBEDDING
    ------------------------------------------------------------------ */
    const embeddingRes = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: question,
    });

    const queryEmbedding = embeddingRes.data[0].embedding;

    /* ------------------------------------------------------------------
       VECTOR SEARCH
    ------------------------------------------------------------------ */
    const { data: matches, error: vectorErr } = await supabase.rpc(
      "match_content_chunks",
      {
        query_embedding: queryEmbedding,
        match_count: maxChunks,
        chapter_filter: chapterId ?? null,
        content_filter: contentId ?? null,
      }
    );

    if (vectorErr) {
      return NextResponse.json({ error: "Vector search failed", details: vectorErr.message }, { status: 500 });
    }

    if (!matches || matches.length === 0) {
      return NextResponse.json({ error: "No relevant context found" }, { status: 404 });
    }

    const typedMatches = matches as ChunkMatch[];

    /* 🟦 LOG: Retrieved chunks */
    console.log("🟦 RAG → Retrieved Chunks:", JSON.stringify(typedMatches.map(m => ({
      id: m.id,
      similarity: m.similarity,
      preview: m.content_text.substring(0, 200)
    })), null, 2));

    /* ------------------------------------------------------------------
       MERGE CONTEXT
    ------------------------------------------------------------------ */
    const contextText = typedMatches
      .map((m, idx) => `# Chunk ${idx + 1} (sim=${m.similarity.toFixed(3)})\n${m.content_text}`)
      .join("\n\n");

    /* 🟦 LOG: Full merged context */
    console.log("🟦 RAG → Merged Context:", contextText.substring(0, 2000)); // limit to avoid huge logs

    // 4.5) Load chapter tree if chapterId is given (for teaching plan especially)


    /* ------------------------------------------------------------------
       FINAL USER MESSAGE
    ------------------------------------------------------------------ */
    /* ------------------------------------------------------------------
   5) FINAL USER MESSAGE (with chapter tree for teaching plan)
------------------------------------------------------------------ */

let finalUserMessage = "";

// Load chapter tree for richer teaching plan
let chapterTree = null;
if (chapterId) {
  const { data: chapterRow } = await supabase
    .from("chapters")
    .select("chapter_tree")
    .eq("id", chapterId)
    .single();

  chapterTree = chapterRow?.chapter_tree ?? null;
}

// Teaching plan gets a special combined prompt
if (purpose === "teaching_plan") {
  finalUserMessage = `
${baseUserPrompt}

### CHAPTER TREE (Concept Map)
${chapterTree ? JSON.stringify(chapterTree, null, 2) : "N/A"}

### TASK
Generate a deeply detailed teaching plan for this chapter.

### CONTEXT (Retrieved ICAI Text)
${contextText}
  `.trim();

} else {
  finalUserMessage = `
${baseUserPrompt}

### QUESTION
${question}

### CONTEXT (Retrieved)
${contextText}
  `.trim();
}


    /* 🟦 LOG: Final user prompt */
    console.log("🟦 RAG → Final User Prompt:", finalUserMessage.substring(0, 4000));

    /* 🟦 LOG: System prompt */
    console.log("🟦 RAG → System Prompt:", systemPrompt);

    
    /* ------------------------------------------------------------------
       CALL OPENAI
    ------------------------------------------------------------------ */
    const completion = await openai.chat.completions.create({
      model: template.model || "gpt-4o-mini",
      temperature: 0.2,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: finalUserMessage },
      ],
       max_tokens: 2000,
    });

    const finalAnswer = completion.choices[0]?.message?.content ?? "";

    /* ------------------------------------------------------------------
       RETURN (now includes debugging data)
    ------------------------------------------------------------------ */
    return NextResponse.json({
      answer: finalAnswer,
      usedChunks: typedMatches.map((m) => ({
        id: m.id,
        contentId: m.content_id,
        sourceType: m.source_type,
        sourceName: m.source_name,
        similarity: m.similarity,
      })),

      // 🟦 Return prompt + context to frontend
      debug: {
        systemPrompt,
        finalUserMessage,
        contextPreview: contextText.substring(0, 2000),
      },
    });

  } catch (err: any) {
    console.error("rag-query fatal error:", err);
    return NextResponse.json(
      { error: "Internal server error", details: err.message },
      { status: 500 }
    );
  }
}
