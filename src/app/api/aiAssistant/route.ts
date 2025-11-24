import { NextResponse } from "next/server";
import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export async function POST(req: Request) {
  const { mode, messages = [], meta } = await req.json();

  try {
    let systemPrompt = "";
    let model = "gpt-4o-mini";
    let temperature = 0.6;

    /* ---------- CHAT MODE ---------- */
    if (mode === "chat") {
      systemPrompt = `
You are an education content planner helping a teacher design chapters.
Chat freely, understand their subject, respond conversationally,
and remember the context of earlier messages.
Subject: ${meta?.subject || "Unknown"}
Course: ${meta?.course || "Unknown"}
Level: ${meta?.level || "Unknown"}
${meta?.group ? `Group: ${meta.group}` : ""}
${meta?.paper ? `Paper: ${meta.paper}` : ""}
`;
      const completion = await openai.chat.completions.create({
        model,
        temperature,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      });
      const reply = completion.choices[0].message?.content?.trim() || "";
      return NextResponse.json({ reply });
    }

    /* ---------- QUICK SUGGEST ---------- */
    if (mode === "suggest") {
      systemPrompt = `
Generate a concise list of chapters for the subject "${meta?.subject}" 
under the ${meta?.course} → ${meta?.level}${meta?.group ? ` → ${meta.group}` : ""}${
        meta?.paper ? ` → ${meta.paper}` : ""
      }.

Return ONLY JSON in this format:
[
  {"chapter_title": "...", "chapter_summary": "..."},
  ...
]
Keep each title short (< 60 chars) and clear.
`;
      const completion = await openai.chat.completions.create({
        model,
        temperature: 0.5,
        messages: [{ role: "system", content: systemPrompt }],
      });

      let text = completion.choices[0].message?.content || "[]";
      text = text.replace(/```json|```/g, "").trim();
      const chapters = JSON.parse(text);
      return NextResponse.json({ chapters });
    }

    /* ---------- GENERATE FINAL (USES CHAT CONTEXT) ---------- */
    if (mode === "generate") {
      systemPrompt = `
You are an expert academic planner finalizing a clean JSON list of chapters
after discussing with the teacher. Use all feedback given in the chat
and output ONLY JSON in this format:

[
  {"chapter_title": "...", "chapter_summary": "..."},
  ...
]

No markdown, no commentary, no explanations.
`;
      const completion = await openai.chat.completions.create({
        model,
        temperature: 0.5,
        messages: [{ role: "system", content: systemPrompt }, ...messages],
      });

      let text = completion.choices[0].message?.content || "[]";
      text = text.replace(/```json|```/g, "").trim();
      const chapters = JSON.parse(text);
      return NextResponse.json({ chapters });
    }

    return NextResponse.json({ error: "Invalid mode" }, { status: 400 });
  } catch (err: any) {
    console.error("AI assistant error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
