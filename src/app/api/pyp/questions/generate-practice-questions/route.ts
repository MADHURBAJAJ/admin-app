import { NextResponse } from "next/server";
import OpenAI from "openai";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY! });

/**
 * POST body: { mappings: [{ concept: string, topic: string, snippet: string }] }
 * Returns: { questions: [{ concept, topic, question }] }
 */
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const mappings = Array.isArray(body.mappings) ? body.mappings : [];
    if (!mappings.length) {
      return NextResponse.json({ error: "No mappings provided" }, { status: 400 });
    }

    const results: Array<{ concept: string, topic: string, question: string }> = [];

    for (const m of mappings) {
      const concept = m.concept ?? "";
      const topic = m.topic ?? "";
      const snippet = m.snippet ?? "";
      if (!concept || !snippet) continue;

      // Build prompt for OpenAI
      const prompt = `You are an expert teacher. Using the context below, generate a NEW, self-contained practice question that tests the concept/topic listed. The question should be clear, complete, and can be practiced in isolation. Do NOT copy the snippet; use it only as inspiration/context.\n\nConcept: ${concept}\nTopic: ${topic}\nContext Snippet: ${snippet}\n\nWrite a new practice question:`;

      let questionText = "";
      try {
        const response = await client.responses.create({ model: "gpt-4.1", input: prompt });
        questionText = (response as any).output_text?.trim() ?? "";
      } catch (err) {
        questionText = "[AI generation failed]";
      }

      results.push({ concept, topic, question: questionText });
    }

    return NextResponse.json({ questions: results });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
