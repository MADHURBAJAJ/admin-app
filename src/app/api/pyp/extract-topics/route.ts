import { NextResponse } from "next/server";
import OpenAI from "openai";

export const runtime = "nodejs";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

export async function POST(req: Request) {
  try {
    const { analysis_text } = await req.json();

    if (!analysis_text || analysis_text.trim().length === 0) {
      return NextResponse.json(
        { error: "analysis_text required" },
        { status: 400 }
      );
    }

    // NEW CLEAN JSON SCHEMA (NO SUBJECT, NO CHAPTERS)
    const prompt = `
Extract ONLY the following arrays from this analysis text. 
Return STRICT VALID JSON and NOTHING ELSE:

{
  "topics": [],
  "subtopics": [],
  "concepts": []
}

RULES:
- Do NOT include "subject"
- Do NOT include "chapters"
- Do NOT invent chapter names
- Topics = broad learning areas or CA concepts
- Subtopics = subdivisions inside each topic
- Concepts = small granular learning ideas

TEXT:
${analysis_text}
`;

    const response = await client.responses.create({
      model: "gpt-4.1",
      input: prompt,
    });

    // Extract text response
    const raw = response.output_text ?? "";

    // Extract only JSON portion
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}") + 1;
    const clean = raw.substring(jsonStart, jsonEnd);

    const parsed = JSON.parse(clean);

    // Guarantee fields exist & correct types
    return NextResponse.json({
      topics: Array.isArray(parsed.topics) ? parsed.topics : [],
      subtopics: Array.isArray(parsed.subtopics) ? parsed.subtopics : [],
      concepts: Array.isArray(parsed.concepts) ? parsed.concepts : [],
    });
  } catch (err: any) {
    console.error("EXTRACT TOPICS ERROR:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
