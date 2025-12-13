// src/app/api/chapter-tree/preview/route.ts
export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { openai } from "@/lib/openai";

// TREE + AI IMPORTS
import { chunkText } from "@/lib/ai/utils/textChunker";
import { uploadTextChunk } from "@/lib/ai/utils/fileUploader";
import { CHAPTER_TREE_PROMPT } from "@/modules/chapter-tree/prompts/chapterTree.prompt";
import { flattenAssistantTree } from "@/modules/chapter-tree/lib";
import { validateTree } from "@/modules/chapter-tree/lib";
import { normalizeExtractedText_base } from "@/lib/preprocess/base";
import { normalizeExtractedText_icaiModule } from "@/lib/preprocess/icaiModule";

// TYPES
import { AssistantTreeNode } from "@/modules/chapter-tree/types";

// ENV
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const CHAPTER_TREE_ASSISTANT_ID = process.env.CHAPTER_TREE_ASSISTANT_ID;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

/* ------------------------------------------
   JSON Extract Helper
------------------------------------------- */
function extractJsonFromText(text: string): any {
  try {
    const c = text
      .replace(/\u2013|\u2014/g, "-")
      .replace(/\u2018|\u2019/g, "'")
      .replace(/\u201C|\u201D/g, '"')
      .replace(/\u2192/g, "->");

    const fenced = c.match(/```json([\s\S]*?)```/i);
    if (fenced) return JSON.parse(fenced[1].trim());

    const anyFence = c.match(/```([\s\S]*?)```/);
    if (anyFence) return JSON.parse(anyFence[1].trim());

    return JSON.parse(c.trim());
  } catch (err) {
    console.error("❌ JSON parse error:", err);
    return null;
  }
}

/* ------------------------------------------
   ICAI Preprocessor
------------------------------------------- */
function preprocess(raw: string, row: any) {
  let txt = normalizeExtractedText_base(raw);

  const isICAI =
    row.content_type === "icai_module" ||
    (row.title || "").toLowerCase().includes("icai");

  if (isICAI) txt = normalizeExtractedText_icaiModule(txt);

  return txt;
}

/* ------------------------------------------
   POST /api/chapter-tree/preview
------------------------------------------- */

export async function POST(req: Request) {
  const start = Date.now();

  if (!CHAPTER_TREE_ASSISTANT_ID) {
    return NextResponse.json(
      { error: "CHAPTER_TREE_ASSISTANT_ID missing" },
      { status: 500 }
    );
  }

  try {
    const { chapter_id } = await req.json();

    if (!chapter_id) {
      return NextResponse.json(
        { error: "chapter_id is required" },
        { status: 400 }
      );
    }

    /* ---------------------------
       1️⃣ Load Chapter
    ---------------------------- */
    const { data: chap } = await supabase
      .from("chapters")
      .select("chapter_name")
      .eq("id", chapter_id)
      .single();

    const chapterName = chap?.chapter_name || `Chapter ${chapter_id.slice(0, 6)}`;

    /* ---------------------------
       2️⃣ Load Contents
    ---------------------------- */
    const { data: contents } = await supabase
      .from("contents")
      .select("*")
      .eq("chapter_id", chapter_id);

    const usable = (contents || []).filter(
      (c) => c.extracted_text?.trim() || c.transcript_text?.trim()
    );

    if (!usable.length) {
      return NextResponse.json(
        { error: "No extracted_text available" },
        { status: 400 }
      );
    }

    /* ---------------------------
       3️⃣ Chunk + Upload
    ---------------------------- */
    const fileIds: string[] = [];

    for (const row of usable) {
      const raw = row.extracted_text || row.transcript_text;
      const clean = preprocess(raw, row);
      const chunks = chunkText(clean, 7000);

      for (let i = 0; i < chunks.length; i++) {
        const fileId = await uploadTextChunk(chunks[i], row.id, i + 1);
        fileIds.push(fileId);
      }
    }

    /* ---------------------------
       4️⃣ Create Thread
    ---------------------------- */
    const thread = await openai.beta.threads.create();

    await openai.beta.threads.messages.create(thread.id, {
      role: "assistant",
      content: `
You MUST call file_search.
You MUST reconstruct ICAI chapter fully.
Return ONLY valid JSON (no markdown).
      `.trim(),
    });

    /* ---------------------------
       5️⃣ User Prompt + Files
    ---------------------------- */
    const prompt = CHAPTER_TREE_PROMPT(chapterName, chapter_id);

    await openai.beta.threads.messages.create(thread.id, {
      role: "user",
      content: prompt,
      attachments: fileIds.map((fid) => ({
        file_id: fid,
        tools: [{ type: "file_search" as const }],
      })),
    });

    /* ---------------------------
       6️⃣ AI Run
    ---------------------------- */
    let run = await openai.beta.threads.runs.create(thread.id, {
      assistant_id: CHAPTER_TREE_ASSISTANT_ID,
      instructions: "Return only pure JSON.",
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

    /* ---------------------------
       7️⃣ Extract JSON
    ---------------------------- */
    const msgs = await openai.beta.threads.messages.list(thread.id);
    const msg = msgs.data.find((m) => m.role === "assistant");

    let raw = "";
    msg?.content.forEach((b) => {
      if (b.type === "text") raw += b.text.value;
    });

    const json = extractJsonFromText(raw);
    if (!json) {
      return NextResponse.json(
        { error: "Invalid JSON returned" },
        { status: 500 }
      );
    }

    const tree: AssistantTreeNode[] = Array.isArray(json) ? json : [json];

    /* ---------------------------
       8️⃣ Flatten + Validate
    ---------------------------- */
    const flat = flattenAssistantTree(chapter_id, tree);
    const valid = validateTree(flat);

    if (!valid.ok) {
      return NextResponse.json(
        { error: "Validation failed", details: valid.error },
        { status: 400 }
      );
    }

    /* ---------------------------
       🔟 Return preview output
    ---------------------------- */
    const t = ((Date.now() - start) / 1000).toFixed(1);

    return NextResponse.json({
      preview: true,
      chapter_id,
      chapter_name: chapterName,
      root_nodes: tree.length,
      flattened_nodes: flat.length,
      duration_seconds: t,
      tree,
      flat,
    });
  } catch (err: any) {
    console.error("💥 PREVIEW ERROR:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
