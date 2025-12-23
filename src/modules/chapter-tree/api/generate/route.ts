// src/app/api/chapter-tree/generate/route.ts
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import { openai } from "@/lib/openai";

// TREE UTILITIES
import { flattenAssistantTree, validateTree } from "@/modules/chapter-tree/lib";

// PREPROCESSORS
import { normalizeExtractedText_base } from "@/lib/preprocess/base";
import { normalizeExtractedText_icaiModule } from "@/lib/preprocess/icaiModule";

// AI HELPERS
import { chunkText } from "@/lib/ai/utils/textChunker";
import { uploadTextChunk } from "@/lib/ai/utils/fileUploader";
import { CHAPTER_TREE_PROMPT } from "@/modules/chapter-tree/prompts/chapterTree.prompt";
import { CHAPTER_TREE_OUTLINE_PROMPT } from "@/modules/chapter-tree/prompts/chapterTreeOutline.prompt";
import { CHAPTER_TREE_CONCEPTS_PROMPT } from "@/modules/chapter-tree/prompts/chapterTreeConcepts.prompt";

// TYPES
import { AssistantTreeNode } from "@/modules/chapter-tree/types";

// ENV
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const CHAPTER_TREE_ASSISTANT_ID = process.env.CHAPTER_TREE_ASSISTANT_ID!;
const MAX_ASSISTANT_ATTACHMENTS = 10;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

/* ----------------------------------------------------------
   Utility: Extract JSON from assistant output
---------------------------------------------------------- */
function extractJsonFromText(text: string): any | null {
  try {
    const cleaned = text
      .replace(/\u2013|\u2014/g, "-")
      .replace(/\u2018|\u2019/g, "'")
      .replace(/\u201C|\u201D/g, '"')
      .replace(/\u2192/g, "->");

    const fenced = cleaned.match(/```json([\s\S]*?)```/i);
    if (fenced) return JSON.parse(fenced[1].trim());

    const anyFence = cleaned.match(/```([\s\S]*?)```/);
    if (anyFence) return JSON.parse(anyFence[1].trim());

    return JSON.parse(cleaned.trim());
  } catch (err) {
    console.error("❌ JSON parse error:", err);
    return null;
  }
}
function parseJsonWithRepair(raw: string): any | null {
  // 1️⃣ First attempt: normal parse
  const direct = extractJsonFromText(raw);
  if (direct) return direct;

  // 2️⃣ Repair attempt: trim garbage before/after JSON
  try {
    const trimmed = raw
      .replace(/^[\s\S]*?([\[{])/m, "$1")   // keep from first { or [
      .replace(/([\]}])[\s\S]*$/m, "$1");  // keep till last } or ]

    return extractJsonFromText(trimmed);
  } catch {
    return null;
  }
}


/* ----------------------------------------------------------
   Preprocess ICAI text for tree generation
---------------------------------------------------------- */
function preprocessForTree(rawText: string, row: any) {
  if (!rawText) return "";

  let text = normalizeExtractedText_base(rawText);

  const isICAI =
    row.content_type === "icai_module" ||
    (row.title || "").toLowerCase().includes("icai");

  if (isICAI) {
    text = normalizeExtractedText_icaiModule(text);
  }

  return text;
}

/* ----------------------------------------------------------
   POST /api/chapter-tree/generate
   Modes:
   - overwrite (default): saves the tree
   - preview: returns tree without saving
---------------------------------------------------------- */
export async function POST(req: Request) {
  const started = Date.now();

  if (!CHAPTER_TREE_ASSISTANT_ID) {
    return NextResponse.json(
      { error: "CHAPTER_TREE_ASSISTANT_ID not set in env." },
      { status: 500 }
    );
  }

  try {
    const { chapter_id, mode = "overwrite" } = await req.json();

    if (!chapter_id) {
      return NextResponse.json(
        { error: "chapter_id is required" },
        { status: 400 }
      );
    }

    /* ------------------------------------------------------
       1️⃣ Load chapter name
    ------------------------------------------------------ */
    const { data: chap, error: chapErr } = await supabase
      .from("chapters")
      .select("chapter_name")
      .eq("id", chapter_id)
      .single();

    if (chapErr) console.error("❌ Chapter load error:", chapErr);

    const chapterName = chap?.chapter_name || `Chapter ${chapter_id.slice(0, 6)}`;

    /* ------------------------------------------------------
       2️⃣ Load all content rows for this chapter
    ------------------------------------------------------ */
    const { data: contents } = await supabase
      .from("contents")
      .select("*")
      .eq("chapter_id", chapter_id);

    const usable = (contents || []).filter(
      (c) => c.extracted_text?.trim() || c.transcript_text?.trim()
    );

    if (!usable.length) {
      return NextResponse.json(
        { error: "No extracted_text found. Run /api/parse-pdf first." },
        { status: 400 }
      );
    }

    /* ------------------------------------------------------
       3️⃣ Preprocess + chunk + upload to OpenAI
    ------------------------------------------------------ */
    const chunkTexts: { index: number; text: string }[] = [];
    const fileIds: string[] = [];

    for (const row of usable) {
      const raw = row.extracted_text || row.transcript_text || "";
      const clean = preprocessForTree(raw, row);
      const chunks = chunkText(clean, 7000);

      for (let i = 0; i < chunks.length; i++) {
        const fileId = await uploadTextChunk(chunks[i], row.id, i + 1);
        fileIds.push(fileId);

        chunkTexts.push({
          index: chunkTexts.length + 1,
          text: chunks[i],
        });
      }
    }

    if (fileIds.length === 0) {
      return NextResponse.json({ error: "No chunks uploaded" }, { status: 400 });
    }

    const isLargeChapter = fileIds.length > MAX_ASSISTANT_ATTACHMENTS;

    console.log("📘 Chapter chunks", {
      chapter_id,
      totalChunks: fileIds.length,
      isLargeChapter,
    });

    /* ------------------------------------------------------
       4️⃣ Create AI thread
    ------------------------------------------------------ */
    const thread = await openai.beta.threads.create();

    await openai.beta.threads.messages.create(thread.id, {
      role: "assistant",
      content: `
You MUST use file_search for all text reconstruction.
You MUST NOT answer without calling file_search.
`.trim(),
    });

    /* ------------------------------------------------------
       5️⃣ User message with file_search attachments
          - small chapter: full-tree prompt
          - large chapter: outline-only prompt
    ------------------------------------------------------ */
    const userPrompt = isLargeChapter
      ? CHAPTER_TREE_OUTLINE_PROMPT(chapterName, chapter_id)
      : CHAPTER_TREE_PROMPT(chapterName, chapter_id);

    const HALF = Math.floor(MAX_ASSISTANT_ATTACHMENTS / 2);
    const limitedFileIds =
      fileIds.length <= MAX_ASSISTANT_ATTACHMENTS
        ? fileIds
        : fileIds.slice(0, HALF).concat(fileIds.slice(-HALF));

    console.log("📎 Attachments sent:", limitedFileIds.length);

    await openai.beta.threads.messages.create(thread.id, {
      role: "user",
      content: userPrompt,
      attachments: limitedFileIds.map((fid) => ({
        file_id: fid,
        tools: [{ type: "file_search" as const }],
      })),
    });

    /* ------------------------------------------------------
       6️⃣ Run assistant
    ------------------------------------------------------ */
    let run = await openai.beta.threads.runs.create(thread.id, {
      assistant_id: CHAPTER_TREE_ASSISTANT_ID,
      instructions: "Return ONLY pure JSON (no markdown).",
    });

    while (run.status === "queued" || run.status === "in_progress") {
      await new Promise((r) => setTimeout(r, 1500));
      run = await openai.beta.threads.runs.retrieve(run.id, {
        thread_id: thread.id,
      });
    }

    if (run.status !== "completed") {
      return NextResponse.json(
        { error: "AI run failed", details: run },
        { status: 500 }
      );
    }

    /* ------------------------------------------------------
       7️⃣ Fetch assistant output + extract JSON
    ------------------------------------------------------ */
    const msgs = await openai.beta.threads.messages.list(thread.id);
    const assistantMsg = msgs.data.find((m) => m.role === "assistant");

    if (!assistantMsg) {
      return NextResponse.json({ error: "No assistant output" }, { status: 500 });
    }

    let raw = "";
    for (const block of assistantMsg.content) {
      if (block.type === "text") raw += block.text.value;
    }

    let json = parseJsonWithRepair(raw);

if (!json) {
  console.warn("⚠️ Invalid JSON on first attempt. Retrying with correction prompt.");

  // Ask assistant to FIX its own output
  await openai.beta.threads.messages.create(thread.id, {
    role: "user",
    content: `
Your previous response was NOT valid JSON.

Return ONLY valid JSON.
No explanation.
No markdown.
No comments.

Fix and resend the FULL JSON.
`.trim(),
  });

  // Re-run assistant
  let retryRun = await openai.beta.threads.runs.create(thread.id, {
    assistant_id: CHAPTER_TREE_ASSISTANT_ID,
    instructions: "Return ONLY valid JSON.",
  });

  while (retryRun.status === "queued" || retryRun.status === "in_progress") {
    await new Promise((r) => setTimeout(r, 1500));
    retryRun = await openai.beta.threads.runs.retrieve(retryRun.id, {
      thread_id: thread.id,
    });
  }

  if (retryRun.status === "completed") {
    const retryMsgs = await openai.beta.threads.messages.list(thread.id);
    const retryMsg = retryMsgs.data.find((m) => m.role === "assistant");

    let retryRaw = "";
    for (const block of retryMsg?.content ?? []) {
      if (block.type === "text") retryRaw += block.text.value;
    }

    json = parseJsonWithRepair(retryRaw);
  }
}

// ❌ Only now we fail
if (!json) {
  console.error("❌ Final JSON failure", {
    chapter_id,
    raw_preview: raw.slice(0, 2000),
  });

  return NextResponse.json(
    { error: "Invalid JSON from assistant after retry" },
    { status: 500 }
  );
}


    /* ------------------------------------------------------
       8️⃣ Small chapter: save directly
    ------------------------------------------------------ */
    if (!isLargeChapter) {
      const tree: AssistantTreeNode[] = Array.isArray(json) ? json : [json];
      const flat = flattenAssistantTree(chapter_id, tree);

      const valid = validateTree(flat);
      if (!valid.ok) {
        return NextResponse.json(
          { error: "Tree validation failed", details: valid.error },
          { status: 400 }
        );
      }

      if (mode === "preview") {
        return NextResponse.json({
          success: true,
          mode,
          chapter_id,
          nodes: flat.length,
          tree,
        });
      }

      await supabase.from("chapter_tree").delete().eq("chapter_id", chapter_id);

      await supabase.from("chapter_tree").insert(
        flat.map((n) => ({
          id: n.id,
          chapter_id: n.chapter_id,
          parent_id: n.parent_id,
          node_type: n.node_type,
          title: n.title,
          summary: n.summary,
          short_explanation: n.short_explanation,
          explanation: n.explanation,
          node_path: n.node_path,
          order_index: n.order_index,
        }))
      );

      const duration = ((Date.now() - started) / 1000).toFixed(1);

      return NextResponse.json({
        success: true,
        chapter_id,
        nodes: flat.length,
        mode: "single-pass",
        duration_seconds: duration,
      });
    }

    /* ------------------------------------------------------
       9️⃣ Large chapter: AUTO-HYBRID
          - json is OUTLINE from assistant
          - extract concepts per chunk (responses API)
          - merge deterministically
          - save
    ------------------------------------------------------ */
    const outlineForLargeChapter = Array.isArray(json) ? json : [json];

    console.log("🧠 Auto extracting concepts", {
      chapter_id,
      chunks: chunkTexts.length,
    });

    const conceptBlocks: any[] = [];

    for (const chunk of chunkTexts) {
      if (!chunk.text.trim()) continue;

      const prompt = CHAPTER_TREE_CONCEPTS_PROMPT(
        chapterName,
        outlineForLargeChapter,
        chunk.index
      );

      const resp = await openai.responses.create({
        model: "gpt-4.1-mini",
        input: prompt + "\n\n" + chunk.text,
      });

      const outputText = resp.output_text ?? "";
      const conceptsJson = extractJsonFromText(outputText);

      if (conceptsJson) {
        conceptBlocks.push({
          chunk_index: chunk.index,
          data: conceptsJson,
        });
      }
    }

    // Merge concepts under subtopics deterministically
    const subtopicConceptMap = new Map<string, string[]>();

    for (const block of conceptBlocks) {
      for (const item of block.data ?? []) {
        const key = String(item?.subtopic ?? "").trim();
        if (!key) continue;

        if (!subtopicConceptMap.has(key)) subtopicConceptMap.set(key, []);

        for (const concept of item?.concepts ?? []) {
          const c = String(concept ?? "").trim();
          if (!c) continue;

          const arr = subtopicConceptMap.get(key)!;
          if (!arr.includes(c)) arr.push(c);
        }
      }
    }

    const finalTree: AssistantTreeNode[] = [];

    for (const t of outlineForLargeChapter as any[]) {
      const topicTitle = String(t?.topic ?? "").trim();
      const subtopics = Array.isArray(t?.subtopics) ? t.subtopics : [];

      if (!topicTitle) continue;

      const topicNode: AssistantTreeNode = {
        title: topicTitle,
        type: "topic",
        children: [],
      };

      for (const s of subtopics) {
        const sub = String(s ?? "").trim();
        if (!sub) continue;

        const subNode: AssistantTreeNode = {
          title: sub,
          type: "subtopic",
          children: [],
        };

        const concepts = subtopicConceptMap.get(sub) || [];
        for (const c of concepts) {
          subNode.children!.push({
            title: c,
            type: "concept",
          });
        }

        topicNode.children!.push(subNode);
      }

      finalTree.push(topicNode);
    }

    const flat = flattenAssistantTree(chapter_id, finalTree);

    const valid = validateTree(flat);
    if (!valid.ok) {
      return NextResponse.json(
        { error: "Tree validation failed", details: valid.error },
        { status: 400 }
      );
    }

    if (mode === "preview") {
      return NextResponse.json({
        success: true,
        mode,
        chapter_id,
        nodes: flat.length,
        outline: outlineForLargeChapter,
        conceptBlocksCount: conceptBlocks.length,
        tree: finalTree,
      });
    }

    await supabase.from("chapter_tree").delete().eq("chapter_id", chapter_id);

    await supabase.from("chapter_tree").insert(
      flat.map((n) => ({
        id: n.id,
        chapter_id: n.chapter_id,
        parent_id: n.parent_id,
        node_type: n.node_type,
        title: n.title,
        summary: n.summary,
        short_explanation: n.short_explanation,
        explanation: n.explanation,
        node_path: n.node_path,
        order_index: n.order_index,
      }))
    );

    const duration = ((Date.now() - started) / 1000).toFixed(1);

    return NextResponse.json({
      success: true,
      chapter_id,
      nodes: flat.length,
      mode: "auto-hybrid",
      duration_seconds: duration,
      totalChunks: chunkTexts.length,
      conceptBlocks: conceptBlocks.length,
    });
  } catch (err: any) {
    console.error("💥 /chapter-tree/generate ERROR:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
