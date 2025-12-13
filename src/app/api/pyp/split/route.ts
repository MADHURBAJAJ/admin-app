// =============================================
// PYP SPLIT API — RETURN QUESTIONS FOR REVIEW
// =============================================

import { NextResponse } from "next/server";
import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});



/* --------------------------------------------------------------------------
   CLEAN OCR TEXT
--------------------------------------------------------------------------- */
function preprocessOCR(rawText: string): string {
  console.log("🧹 [PREPROCESS] Cleaning OCR text...");

  if (!rawText || typeof rawText !== "string") return "";

  return rawText
    .replace(/\n\s*\n/g, "\n")
    .replace(/Page\s*\d+/gi, "")
    .replace(/\f/g, "")
    .trim();
}

/* --------------------------------------------------------------------------
   EXTRACT JSON SAFELY (REMOVES ``` FENCES, TRAILING TEXT, ETC.)
--------------------------------------------------------------------------- */
function extractJson(text: string) {
  console.log("🛠 [JSON] Raw model output:\n", text);

  // Remove markdown fences
  let cleaned = text
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  console.log("🛠 [JSON] After fence removal:\n", cleaned);

  // Extract between first { and last }
  const firstBrace = cleaned.indexOf("{");
  const lastBrace = cleaned.lastIndexOf("}");

  if (firstBrace !== -1 && lastBrace !== -1) {
    cleaned = cleaned.substring(firstBrace, lastBrace + 1);
  }

  console.log("🛠 [JSON] After brace extraction:\n", cleaned);

  // Attempt parse
  try {
    const parsed = JSON.parse(cleaned);
    console.log("✅ [JSON] Successfully parsed JSON.");
    return parsed;
  } catch (e) {
    console.error("❌ [JSON] FAILED PARSE. Cleaned text was:\n", cleaned);
    throw e;
  }
}

/* --------------------------------------------------------------------------
   BUILD PROMPT FOR GPT
--------------------------------------------------------------------------- */
function buildPrompt(cleanedText: string) {
  return `
You are an exam-paper parser.

Return STRICT JSON ONLY:

{
  "questions": [
    {
      "question_number": "1",
      "question_text": "",
      "subparts": [ { "label": "a", "text": "" } ]
    }
  ]
}

NO markdown fences.
NO explanations.
NO commentary.

TEXT TO PARSE:
${cleanedText}
`;
}

/* --------------------------------------------------------------------------
   CALL OPENAI PARSER WITH SAFE JSON EXTRACTION
--------------------------------------------------------------------------- */
async function callOpenAIParser(prompt: string) {
  console.log("🤖 [OPENAI] Calling responses.parse()...");

  const response = await client.responses.parse({
    model: "gpt-4.1",
    input: prompt, // ⭐ ONLY ALLOWED BY YOUR SDK
  });

  console.log("🤖 [OPENAI RAW OUTPUT]:\n", response.output_text);

  // Clean → extract → parse
  const json = extractJson(response.output_text);

  return json;
}

/* --------------------------------------------------------------------------
   SANITIZE QUESTIONS (ENSURE CONSISTENT FORMAT)
--------------------------------------------------------------------------- */
function sanitizeQuestions(data: any) {
  console.log("🧪 [SANITIZE] Normalizing extracted questions...");

  if (!data || !Array.isArray(data.questions)) {
    console.log("⚠️ No questions array found in parsed JSON.");
    return [];
  }

  return data.questions.map((q: any, i: number) => ({
    id: crypto.randomUUID(),
    question_number: q.question_number ?? `${i + 1}`,
    question_text: q.question_text?.trim() ?? "",
    subparts: q.subparts ?? [],
  }));
}

/* --------------------------------------------------------------------------
   POST HANDLER — RETURN QUESTIONS FOR DROPDOWN UI
--------------------------------------------------------------------------- */
export async function POST(req: Request) {
  console.log("\n---------------------------------------------");
  console.log("📥 [SPLIT API] Incoming request...");
  console.log("---------------------------------------------");

  try {
    const { paper_id, raw_text } = await req.json();

    if (!paper_id || !raw_text) {
      return NextResponse.json(
        { error: "paper_id and raw_text required" },
        { status: 400 }
      );
    }

    // STEP 1 — preprocess
    const cleaned = preprocessOCR(raw_text);

    // STEP 2 — build OpenAI prompt
    const prompt = buildPrompt(cleaned);

    // STEP 3 — call OpenAI parser
    const json = await callOpenAIParser(prompt);

    // STEP 4 — sanitize
    const questions = sanitizeQuestions(json);

    console.log("📦 [OUTPUT] Returning questions:", questions.length);

    return NextResponse.json({
      status: "preview",
      total_questions: questions.length,
      questions,
      raw_json: json, // optional: for debugging
    });

  } catch (err: any) {
    console.error("🔥 [FATAL ERROR]:", err);

    return NextResponse.json(
      {
        error: err.message ?? "Unexpected error",
        stack: err.stack ?? null,
      },
      { status: 500 }
    );
  }
}
