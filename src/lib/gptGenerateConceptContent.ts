// src/lib/gptGenerateConceptContent.ts
import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

export async function generateConceptContentFromGPT(
  prompt: string
): Promise<any | null> {
  const completion = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content:
          "You are an AI that outputs ONLY valid JSON, no prose, no markdown fences.",
      },
      { role: "user", content: prompt },
    ],
    temperature: 0.4,
  });

  const raw = completion.choices[0].message?.content || "";

  try {
    const parsed = JSON.parse(raw);
    return parsed;
  } catch (err) {
    console.error("❌ Failed to parse GPT JSON:", err, raw);
    return null;
  }
}
