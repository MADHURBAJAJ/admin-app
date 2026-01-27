import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";
import { tryParseJsonWithRetries } from "../jsonRetry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

type ReqBody = {
  question_id?: string;
  question?: string;
  linked_chapters: string[]; // strings like "1.2 Chapter name"
};

export async function POST(req: Request) {
  try {
    const body: ReqBody = await req.json();

    if (!Array.isArray(body.linked_chapters)) {
      return NextResponse.json({ error: "linked_chapters (array) is required" }, { status: 400 });
    }

    let questionText = body.question;
    if (!questionText && body.question_id) {
      const { data, error } = await supabase
        .from("pyp_questions")
        .select("question_text")
        .eq("id", body.question_id)
        .maybeSingle();
      if (error || !data) return NextResponse.json({ error: "Question not found" }, { status: 404 });
      questionText = data.question_text;
    }

    if (!questionText) return NextResponse.json({ error: "question or question_id required" }, { status: 400 });

    const results: Record<string, any> = {};

    // Map linked_chapters strings back to chapter rows and fetch their chapter_tree
    for (const entry of body.linked_chapters) {
      const name = typeof entry === "string" ? entry.replace(/^\s*\d[\d\.]*\s+/, "").trim() : String(entry);

      // try exact match first
      let { data: chapters } = await supabase.from("chapters").select("id, chapter_name").eq("chapter_name", name).limit(5);
      if (!chapters || chapters.length === 0) {
        // fallback to ilike
        const like = `%${name.replace(/%/g, "\\%")}%`;
        const { data } = await supabase.from("chapters").select("id, chapter_name").ilike("chapter_name", like).limit(5);
        chapters = data || [];
      }

      if (!chapters || chapters.length === 0) {
        results[entry] = { error: "chapter not found in DB", mappings: [] };
        continue;
      }

      // Assume first match is intended; fetch chapter_tree rows for that chapter id
      const chapterId = chapters[0].id;
      const { data: treeRows } = await supabase
        .from("chapter_tree")
        .select("id, node_path, title, node_type, summary")
        .eq("chapter_id", chapterId)
        .order("node_path", { ascending: true });

      const nodes = (treeRows || []).map((r: any) => ({ path: r.node_path, title: r.title, type: r.node_type, summary: r.summary }));

      results[entry] = { chapter_id: chapterId, chapter_name: chapters[0].chapter_name, nodes };
    }


    // Build prompt: include question and for each chapter its nodes. Ask model to choose topic/subtopic/concept from nodes only, and extract the relevant snippet for each mapping.
    let prompt = `You are an expert curriculum mapper. For the QUESTION below, examine each provided chapter's tree nodes and map which node(s) correspond to the Topic, Subtopic and Concept tested by the question. Use ONLY the node titles provided for each chapter — do NOT invent new topics. For each chapter, return an array (possibly empty) of mappings where each mapping has: { "topic": "<node title>", "subtopic": "<node title>", "concept": "<node title>", "snippet": "<exact part of the question that tests this concept/topic>" } . If no appropriate concept is found within that chapter's nodes, include a single mapping with "concept": null and a note "concept not found".\n\nFor each mapping, the 'snippet' must be the exact part of the question that tests the concept/topic/subtopic.\n\nReturn STRICT JSON with a top-level key "chapter_mappings" that maps the original chapter string to its array of mappings.\n\nQUESTION:\n${questionText}\n\n`;

    for (const key of Object.keys(results)) {
      const info = results[key];
      if (info.error) {
        prompt += `CHAPTER: ${key} — ERROR: ${info.error}\n\n`;
        continue;
      }
      prompt += `CHAPTER: ${key} (id:${info.chapter_id}, name:${info.chapter_name})\n`;
      for (const n of info.nodes.slice(0, 500)) {
        const title = (n.title || "").replace(/\s+/g, " ").trim();
        prompt += `${n.path} | ${n.type} | ${title}\n`;
      }
      prompt += `\n`;
    }

    prompt += `\nJSON FORMAT EXAMPLE:\n{ "chapter_mappings": { "1.2 Chapter A": [{ "topic": "Topic Title", "subtopic": "Subtopic Title", "concept": "Concept Title", "snippet": "Relevant part of the question" }], "2 Chapter B": [] } }\n`;

    try {
      const modelToUse = (body as any).model || process.env.PYP_AI_MODEL || "gpt-4.1";
      const response = await client.responses.create({ model: modelToUse, input: prompt });
      const text: string = (response as any).output_text ?? "";

      // Parse and ensure each mapping has a 'snippet' property
      const parsed = (await tryParseJsonWithRetries(text, "chapter_mappings", client, modelToUse, 4, 400)) || null;
      if (parsed && parsed.chapter_mappings) {
        // Defensive: ensure snippet is present for each mapping
        for (const ch of Object.keys(parsed.chapter_mappings)) {
          const arr = parsed.chapter_mappings[ch];
          if (Array.isArray(arr)) {
            parsed.chapter_mappings[ch] = arr.map((m: any) => ({ ...m, snippet: typeof m.snippet === "string" ? m.snippet : "" }));
          }
        }
        return NextResponse.json({ chapter_mappings: parsed.chapter_mappings ?? {}, raw: text, meta: results });
      }

      return NextResponse.json({ chapter_mappings: {}, raw: text, meta: results });
    } catch (err: any) {
      console.error("AI error in extract-topics-from-chapters:", err);
      return NextResponse.json({ error: "AI request failed", details: err.message }, { status: 500 });
    }
  } catch (err: any) {
    console.error("extract-topics-from-chapters route error:", err);
    return NextResponse.json({ error: err.message ?? "Unexpected error" }, { status: 500 });
  }
}
