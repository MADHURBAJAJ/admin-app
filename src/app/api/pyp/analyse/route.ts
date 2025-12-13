// =========================================================
// API: /api/pyp/analyse  (v3.0 — Readable Text Output)
// PURPOSE: Analyse CA questions and return readable text
// =========================================================

import { NextResponse } from "next/server";
import OpenAI from "openai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

// -----------------------------------------------------------
// PROMPT — RETURN TEXT, NOT JSON
// -----------------------------------------------------------
function buildPrompt(question: string) {
  return `
You are an expert CA Faculty (Financial Reporting, AFM, Audit, Tax, Law, SM, Costing).

Analyse the following exam question in detail.

DO NOT solve the question.

Your output must be clear and structured, like this:

Subject: …
Chapter: …
Difficulty Level: …
Question Type: …

Topics Covered:
• topic 1
• topic 2
• topic 3

Subtopics:
• subtopic 1
• subtopic 2

Concepts Tested:
• concept 1
• concept 2

Relevant Standards:
• Ind AS / AS / Sec references

What The Examiner Is Testing:
(4–6 line explanation)

Common Mistakes Students Make:
• mistake 1
• mistake 2

Recommended Study Sources:
• ICAI SM chapter
• RTP/MTP reference

The output must be CLEAN, READABLE, and without JSON or code formatting.

QUESTION:
${question}
`;
}

// -----------------------------------------------------------
// POST HANDLER
// -----------------------------------------------------------
export async function POST(req: Request) {
  try {
    const { question } = await req.json();

    if (!question || typeof question !== "string") {
      return NextResponse.json(
        { error: "question (string) is required" },
        { status: 400 }
      );
    }

    let aiText = "";

    try {
      const response = await client.responses.create({
        model: "gpt-4.1",
        input: buildPrompt(question),
      });

      aiText = (response as any).output_text ?? "";
    } catch (err: any) {
      console.error("🔥 AI Error:", err);
      return NextResponse.json(
        { error: "AI request failed", details: err.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      status: "ok",
      analysis_text: aiText.trim(),
    });
  } catch (err: any) {
    console.error("🔥 Unexpected Error:", err);
    return NextResponse.json(
      {
        error: "Unexpected server error",
        details: err.message,
      },
      { status: 500 }
    );
  }
}
