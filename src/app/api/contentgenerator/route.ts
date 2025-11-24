// app/api/contentgenerator/route.ts
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  try {
    const { purpose, prompt, resources } = await req.json();

    if (!resources || !Array.isArray(resources) || resources.length === 0) {
      return NextResponse.json(
        { result: "No resources provided to AI." },
        { status: 400 }
      );
    }

    // Build a rich, structured resource block
    const resourceBlock = resources
      .map((r: any, idx: number) => {
        const type = r.content_type || r.type || "other";
        const title = r.title || r.name || `Resource ${idx + 1}`;
        const teacher = r.teacher_name || "";
        const text =
          r.transcript ||
          r.ai_text ||
          r.content ||
          r.description ||
          "";

        const header = `RESOURCE ${idx + 1}
Type: ${type.toUpperCase()}
Title: ${title}${teacher ? ` (Teacher: ${teacher})` : ""}`;

        if (!text) {
          return `${header}
Text: (no transcript/text captured – ignore this if not useful)`;
        }

        return `${header}

Text:
${text}`;
      })
      .join("\n\n-------------------------\n\n");

    const finalPrompt = `
You are a senior CA faculty for ICAI exams.
You specialise in creating chapter modules that look like faculty notes + exam kit combined.

The user has given you some pre-processed resources (transcripts / notes / ICAI extracts).

================= INPUT CONTEXT =================
${resourceBlock}
=================================================

================= USER REQUEST ==================
${prompt}
=================================================

STRICT RULES:
- Use ONLY the above resources and context – do not invent extra chapters.
- Depth level = CA Final (Advanced Financial Management).
- Structure the output cleanly using markdown: headings, bullets, tables (if needed).
- For teaching-modules, follow this pattern for EACH concept:
  1. Concept explanation
  2. Simple example / analogy
  3. Numerical illustration (if applicable)
  4. MCQs with answers
  5. Key exam notes / traps
- If information is missing in the resources, gracefully say what cannot be covered instead of hallucinating.
`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content:
              "You are a master ICAI CA faculty. You always respond with structured, exam-oriented teaching notes.",
          },
          { role: "user", content: finalPrompt },
        ],
        temperature: 0.6,
        max_tokens: 6000,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("OpenAI API error:", data);
      return NextResponse.json(
        {
          result:
            "Error from AI service. Check server logs for details.",
        },
        { status: 500 }
      );
    }

    const aiText =
      data.choices?.[0]?.message?.content?.trim() ||
      "No response received from AI.";

    return NextResponse.json({ result: aiText });
  } catch (err: any) {
    console.error("AI error in /api/contentgenerator:", err);
    return NextResponse.json(
      { result: "Error contacting AI service." },
      { status: 500 }
    );
  }
}
