// src/app/api/rag-query/route.ts
import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";
import { openai } from "@/lib/openai";

export const maxDuration = 120;

const SYSTEM_PROMPTS: Record<string, string> = {
  chapter_plan:
    "You are an expert CA faculty. Using ONLY the provided context, create a detailed concept-wise chapter plan. Include headings, subheadings, concept flow, and where relevant, mention numerical illustration topics without inventing anything not supported by the context.",
  mind_map:
    "You are an expert CA faculty. Using ONLY the provided context, create a hierarchical mind map (bullet hierarchy) with main topics, subtopics, and relationships.",
  question_bank:
    "You are an assessment expert for CA students. Using ONLY the provided context, create a high-quality mix of conceptual, numerical, and exam-style questions with brief answers.",
  summary:
    "Summarize the chapter using ONLY the provided context. Preserve all important definitions, formulas, and result statements.",
  generic:
    "You are a helpful teaching assistant. Use ONLY the provided context. If something is not in the context, say you don't have enough information.",
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      question,
      chapterId,
      contentId,
      maxChunks = 20,
      purpose = "generic",
    }: {
      question: string;
      chapterId?: string;
      contentId?: string;
      maxChunks?: number;
      purpose?: string;
    } = body;

    if (!question) {
      return NextResponse.json(
        { error: "question is required" },
        { status: 400 }
      );
    }

    const systemPrompt = SYSTEM_PROMPTS[purpose] ?? SYSTEM_PROMPTS.generic;

    // 1) Embed the question
    const emb = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: question,
    });
    const queryEmbedding = emb.data[0].embedding;

    // 2) Vector search via Supabase RPC
    const { data: matches, error: matchError } = await supabase.rpc(
      "match_content_chunks",
      {
        query_embedding: queryEmbedding,
        match_count: maxChunks,
        chapter_filter: chapterId ?? null,
        content_filter: contentId ?? null,
      }
    );

    if (matchError) {
      console.error("match_content_chunks error:", matchError);
      return NextResponse.json(
        { error: "Failed to fetch matching chunks", details: matchError.message },
        { status: 500 }
      );
    }

    if (!matches || matches.length === 0) {
      return NextResponse.json(
        { error: "No relevant context found" },
        { status: 404 }
      );
    }

    const contextText = matches
      .map(
        (m: any, idx: number) =>
          `# Chunk ${idx + 1} (similarity: ${m.similarity?.toFixed(3) ?? "?"})\n${m.content_text}`
      )
      .join("\n\n");

    // 3) Call GPT with context
    const completion = await openai.chat.completions.create({
      model: "gpt-4.1-mini", // or "gpt-4.1" if you want better
      messages: [
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: `QUESTION:\n${question}\n\nCONTEXT:\n${contextText}`,
        },
      ],
      temperature: 0.2,
    });

    const answer = completion.choices[0]?.message?.content ?? "";

    return NextResponse.json({
      answer,
      usedChunks: matches.map((m: any) => ({
        id: m.id,
        chapterId: m.chapter_id,
        contentId: m.content_id,
        sourceType: m.source_type,
        sourceName: m.source_name,
        similarity: m.similarity,
      })),
    });
  } catch (err: any) {
    console.error("rag-query error:", err);
    return NextResponse.json(
      { error: "Internal server error", details: err.message },
      { status: 500 }
    );
  }
}
