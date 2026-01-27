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

// use helper tryParseJsonWithRetries

type ReqBody = {
  question_id?: string;
  question?: string;
  chapter_listing?: string; // indented listing provided by client
};

export async function POST(req: Request) {
  try {
    const body: ReqBody = await req.json();

    let questionText = body.question;
    if (!questionText && body.question_id) {
      const { data, error } = await supabase
        .from("pyp_questions")
        .select("question_text")
        .eq("id", body.question_id)
        .maybeSingle();
      if (error || !data) {
        return NextResponse.json({ error: "Question not found" }, { status: 404 });
      }
      questionText = data.question_text;
    }

    if (!questionText) {
      return NextResponse.json({ error: "question or question_id required" }, { status: 400 });
    }

    const chapterListing = body.chapter_listing ?? null;

    // Build a focused prompt that asks the model to map the question to the provided indented chapters
    let prompt = `You are an expert curriculum mapper. Given the exam question and the indented list of chapters below, identify which chapter(s) the question maps to. Use only the chapter entries provided — do not invent or merge chapters. Return STRICT JSON with a single key \"linked_chapters\" containing an array of strings representing the chapter numbering and name exactly as they appear in the listing. If none match, return an empty array.\n\nQUESTION:\n${questionText}\n\n`;

    if (chapterListing) {
      prompt += `CHAPTER LISTING:\n${chapterListing}\n\n`;
    } else {
      prompt += `CHAPTER LISTING: (none provided)\n\n`;
    }

    prompt += `JSON FORMAT:\n{ "linked_chapters": ["1.2 Chapter name", "2 Chapter name"] }\n`;

    try {
      const modelToUse = (body as any).model || process.env.PYP_AI_MODEL || "gpt-4.1";
      const response = await client.responses.create({ model: modelToUse, input: prompt });
      const text: string = (response as any).output_text ?? "";

  // tolerant parse with multi-retry exponential backoff
  const parsed = (await tryParseJsonWithRetries(text, "linked_chapters", client, modelToUse, 4, 400)) || null;
      if (parsed && Array.isArray(parsed.linked_chapters)) {
        return NextResponse.json({ linked_chapters: parsed.linked_chapters, raw: text });
      }

      return NextResponse.json({ linked_chapters: [], raw: text });
    } catch (err: any) {
      console.error("AI error while mapping chapters:", err);
      return NextResponse.json({ error: "AI request failed", details: err.message }, { status: 500 });
    }
  } catch (err: any) {
    console.error("Map chapters route error:", err);
    return NextResponse.json({ error: err.message ?? "Unexpected error" }, { status: 500 });
  }
}
