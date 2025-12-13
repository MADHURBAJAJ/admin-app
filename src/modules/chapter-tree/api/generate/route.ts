// src/app/api/chapter-tree/generate/route.ts
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

import { openai } from "@/lib/openai";

// TREE UTILITIES
import { flattenAssistantTree } from "@/modules/chapter-tree/lib";
import { validateTree } from "@/modules/chapter-tree/lib";

// PREPROCESSORS
import { normalizeExtractedText_base } from "@/lib/preprocess/base";
import { normalizeExtractedText_icaiModule } from "@/lib/preprocess/icaiModule";

// AI HELPERS
import { chunkText } from "@/lib/ai/utils/textChunker";
import { uploadTextChunk } from "@/lib/ai/utils/fileUploader";
import { CHAPTER_TREE_PROMPT } from "@/modules/chapter-tree/prompts/chapterTree.prompt";

// TYPES
import { AssistantTreeNode } from "@/modules/chapter-tree/types";

// ENV
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const CHAPTER_TREE_ASSISTANT_ID = process.env.CHAPTER_TREE_ASSISTANT_ID;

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
      return NextResponse.json({ error: "chapter_id is required" }, { status: 400 });
    }

    /* ------------------------------------------------------
       1️⃣ Load chapter name
    ------------------------------------------------------ */
    const { data: chap, error: chapErr } = await supabase
      .from("chapters")
      .select("chapter_name")
      .eq("id", chapter_id)
      .single();

    if (chapErr) {
      console.error("❌ Chapter load error:", chapErr);
    }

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
    const fileIds: string[] = [];

    for (const row of usable) {
      const raw = row.extracted_text || row.transcript_text || "";
      const clean = preprocessForTree(raw, row);
      const chunks = chunkText(clean, 7000);

      for (let i = 0; i < chunks.length; i++) {
        const fileId = await uploadTextChunk(chunks[i], row.id, i + 1);
        fileIds.push(fileId);
      }
    }

    if (!fileIds.length) {
      return NextResponse.json({ error: "No chunks uploaded" }, { status: 400 });
    }

    /* ------------------------------------------------------
       4️⃣ Create AI thread
    ------------------------------------------------------ */
    const thread = await openai.beta.threads.create();

    // RULES message
    await openai.beta.threads.messages.create(thread.id, {
      role: "assistant",
      content: `
You MUST use file_search for all text reconstruction.
You MUST NOT answer without calling file_search.
You MUST build complete ICAI Topic → Subtopic → Concept hierarchy.
      `.trim(),
    });

    /* ------------------------------------------------------
       5️⃣ User message with file_search attachments
    ------------------------------------------------------ */
    const userPrompt = CHAPTER_TREE_PROMPT(chapterName, chapter_id);

    await openai.beta.threads.messages.create(thread.id, {
      role: "user",
      content: userPrompt,
      attachments: fileIds.map((fid) => ({
        file_id: fid,
        tools: [{ type: "file_search" as const }],
      })),
    });

    /* ------------------------------------------------------
       6️⃣ Run assistant
    ------------------------------------------------------ */
    let run = await openai.beta.threads.runs.create(thread.id, {
      assistant_id: CHAPTER_TREE_ASSISTANT_ID,
      instructions: "Return **ONLY pure JSON**, no markdown."
    });

    // Poll until completed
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

    const json = extractJsonFromText(raw);
    if (!json) {
      return NextResponse.json(
        { error: "Invalid JSON from assistant" },
        { status: 500 }
      );
    }

    const tree: AssistantTreeNode[] = Array.isArray(json) ? json : [json];

    /* ------------------------------------------------------
       8️⃣ Flatten → DB rows
    ------------------------------------------------------ */
    const flat = flattenAssistantTree(chapter_id, tree);

    const valid = validateTree(flat);
    if (!valid.ok) {
      return NextResponse.json(
        { error: "Tree validation failed", details: valid.error },
        { status: 400 }
      );
    }

    /* ------------------------------------------------------
       9️⃣ Mode: preview | overwrite | append
    ------------------------------------------------------ */
    if (mode === "preview") {
      return NextResponse.json({
        mode,
        chapter_id,
        nodes: flat.length,
        tree,
      });
    }

    if (mode === "overwrite") {
      await supabase.from("chapter_tree").delete().eq("chapter_id", chapter_id);
    }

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

    /* ------------------------------------------------------
       🔟 Done
    ------------------------------------------------------ */
    const duration = ((Date.now() - started) / 1000).toFixed(1);

    return NextResponse.json({
      success: true,
      chapter_id,
      nodes: flat.length,
      duration_seconds: duration,
    });

  } catch (err: any) {
    console.error("💥 /chapter-tree/generate ERROR:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
