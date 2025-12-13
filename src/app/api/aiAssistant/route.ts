import { NextResponse } from "next/server";
import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function POST(req: Request) {
  const { mode, messages = [], meta } = await req.json();

  try {
    let systemPrompt = "";
    let model = "gpt-4o-mini";
    let temperature = 0.6;

    /* -----------------------------------------------------------
     *  CHAT MODE
     * --------------------------------------------------------- */
    if (mode === "chat") {
      systemPrompt = `
You are an expert education content designer helping a teacher refine
a chapter structure. 
Chat freely, be friendly, and use previous messages as context.

Subject Mode / Paper Mode:
- Subject: ${meta?.subject || "Unknown"}
- Paper: ${meta?.paper || "None (subject directly under level)"}

Course: ${meta?.course || "Unknown"}
Level: ${meta?.level || "Unknown"}
${meta?.group ? `Group: ${meta.group}` : ""}
`;

      const completion = await openai.chat.completions.create({
        model,
        temperature,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      });

      const reply =
        completion.choices[0]?.message?.content?.trim() || "(no reply)";
      return NextResponse.json({ reply });
    }

    /* -----------------------------------------------------------
     *  QUICK SUGGEST MODE
     * --------------------------------------------------------- */
    if (mode === "suggest") {
      systemPrompt = `
Generate a clean list of chapters for:

Course → ${meta?.course}
Level → ${meta?.level}
${meta?.group ? `Group → ${meta.group}` : ""}
${meta?.paper ? `Paper → ${meta.paper}` : ""}
Subject → ${meta?.subject}

Strict rules:
- Return ONLY valid JSON array.
- Each chapter title < 60 characters.
- Keep summaries short (1–2 lines).
- No markdown, no notes, no comments, no explanations.

JSON format:
[
  { "chapter_title": "string", "chapter_summary": "string" }
]
`;

      const completion = await openai.chat.completions.create({
        model,
        temperature: 0.4,
        messages: [{ role: "system", content: systemPrompt }],
      });

      let raw = completion.choices[0]?.message?.content || "[]";

      // Strip code fences just in case
      raw = raw.replace(/```json|```/g, "").trim();

      let chapters = [];
      try {
        chapters = JSON.parse(raw);
      } catch {
        chapters = [];
      }

      return NextResponse.json({ chapters });
    }

    /* -----------------------------------------------------------
     *  GENERATE FINAL MODE (uses chat context)
     * --------------------------------------------------------- */
    if (mode === "generate") {
      systemPrompt = `
You are an expert academic chapter architect.

Final goal → Produce the refined chapter list based on the chat discussion.

Strict output rule:
Return ONLY JSON array in the format:
[
  { "chapter_title": "string", "chapter_summary": "string" }
]

No markdown, no extra keys, no text outside JSON.
`;

      const completion = await openai.chat.completions.create({
        model,
        temperature: 0.4,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      });

      let raw = completion.choices[0]?.message?.content || "[]";
      raw = raw.replace(/```json|```/g, "").trim();

      let chapters = [];
      try {
        chapters = JSON.parse(raw);
      } catch {
        chapters = [];
      }

      return NextResponse.json({ chapters });
    }

    /* -----------------------------------------------------------
     * INVALID MODE
     * --------------------------------------------------------- */
    return NextResponse.json({ error: "Invalid mode" }, { status: 400 });
  } catch (err: any) {
    console.error("AI assistant error:", err);
    return NextResponse.json(
      { error: err?.message || "AI error" },
      { status: 500 }
    );
  }
}
