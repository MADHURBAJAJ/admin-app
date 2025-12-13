import { NextResponse } from "next/server";
import OpenAI from "openai";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

/* -------------------------------
   Build Prompt
-------------------------------- */
function buildPrompt(mode: string, text: string) {
  switch (mode) {
    case "question":
      return `
Improve the following CA exam question for clarity and professionalism.
Do NOT change meaning. 
Return ONLY the improved question text.

Question:
${text}
`;

    case "subpart":
      return `
Improve this exam subpart for clarity. 
Do NOT change meaning.
Return ONLY the improved text.

Subpart:
${text}
`;

    default:
      return `
Improve the following text.
Return only the improved version:

${text}
`;
  }
}

/* -------------------------------
   POST Handler
-------------------------------- */
export async function POST(req: Request) {
  try {
    const { mode, text } = await req.json();

    if (!text || typeof text !== "string") {
      return NextResponse.json(
        { error: "Missing text" },
        { status: 400 }
      );
    }

    const prompt = buildPrompt(mode, text);

    console.log("🧠 Calling OpenAI (v6.9.1)…");

    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini", // fast + cheap + excellent for editing
      messages: [
        { role: "system", content: "You are an expert CA question editor." },
        { role: "user", content: prompt }
      ],
      temperature: 0.2,
    });

    const improved =
      completion.choices?.[0]?.message?.content?.trim() ?? "";

    console.log("✨ Improved:", improved);

    return NextResponse.json({
      success: true,
      improved_text: improved,
    });

  } catch (err: any) {
    console.error("🔥 Improve API Error:", err);
    return NextResponse.json(
      { error: err.message || "Unexpected error" },
      { status: 500 }
    );
  }
}
