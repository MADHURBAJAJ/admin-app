import { NextResponse } from "next/server";
import { openai } from "@/lib/openai";

export const runtime = "nodejs";

function extractEnumerated(text: string): string[] {
  const parts = text
    .split(/\n\s*\d+\)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length >= 2) return parts;

  const parts2 = text
    .split(/\n\s*\d+[.)]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts2.length >= 2) return parts2;

  return [];
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const {
      questions,
      instruction,
      chapter_name,
      topic_name,
      concept_name,
      attempt,
    } = body || {};

    if (!Array.isArray(questions) || questions.length === 0) {
      return NextResponse.json(
        { success: false, error: "No questions provided for refinement" },
        { status: 400 }
      );
    }

    if (!instruction || typeof instruction !== "string") {
      return NextResponse.json(
        { success: false, error: "Refine instruction is required" },
        { status: 400 }
      );
    }

    const metaLines: string[] = [];
    if (attempt) metaLines.push(`Attempt/context: ${attempt}`);
    if (chapter_name) metaLines.push(`Chapter: ${chapter_name}`);
    if (topic_name) metaLines.push(`Topic: ${topic_name}`);
    if (concept_name) metaLines.push(`Concept: ${concept_name}`);

    const promptParts = [
      metaLines.join(" | "),
      "",
      `Refinement instruction: ${instruction}`,
      "",
      "Current generated questions:",
      ...questions.map((q: string, i: number) => `${i + 1}) ${q}`),
      "",
      "Return the revised list of questions only, numbered as 1) 2) ... each on its own line, with no explanations, no answers, and no markdown.",
    ].filter(Boolean);

    const prompt = promptParts.join("\n");

    const resp = await openai.responses.create({
      model: "gpt-4.1",
      input: prompt,
      temperature: 0.5,
    });

    const assistantText = resp.output_text || "";
    const revised = extractEnumerated(assistantText);

    return NextResponse.json({
      success: true,
      questions: revised.length ? revised : questions,
      raw: assistantText,
    });
  } catch (err: any) {
    console.error("generate-concept-practice/refine error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Server error" },
      { status: 500 }
    );
  }
}
