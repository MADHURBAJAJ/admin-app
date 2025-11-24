import OpenAI from "openai";
import { NextResponse } from "next/server";

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

type RequestBody = {
  // context strings are sent directly from the UI so we don't need DB reads here
  course_name: string;
  level_name?: string;
  group_name?: string | null;
  paper_number?: string | null;
  paper_title?: string | null;

  // course hierarchy flags to decide suggestion mode
  has_groups: boolean;
  has_papers: boolean;
};

/**
 * Returns:
 *  {
 *    mode: "subjects" | "papers",
 *    items: string[]
 *  }
 * If mode === "papers", caller should create `papers` (paper_title; auto paper_number).
 * If mode === "subjects", caller should create `subjects`.
 */
export async function POST(req: Request) {
  try {
    const body = (await req.json()) as RequestBody;

    const {
      course_name,
      level_name,
      group_name,
      paper_number,
      paper_title,
      has_groups,
      has_papers,
    } = body;

    // Decide suggestion mode based on hierarchy context
    // If paper is present → suggest SUBJECTS for that paper
    // Else if groups+pairs and group present -> suggest PAPERS
    // Else if papers without groups at level -> suggest PAPERS
    // Else → suggest SUBJECTS for the level directly
    let mode: "subjects" | "papers" = "subjects";
    if (paper_title || paper_number) {
      mode = "subjects";
    } else if ((has_groups && has_papers && group_name) || (!has_groups && has_papers)) {
      mode = "papers";
    } else {
      mode = "subjects";
    }

    const contextLines: string[] = [
      `Course: ${course_name}`,
      level_name ? `Level: ${level_name}` : "",
      group_name ? `Group: ${group_name}` : "",
      paper_number || paper_title
        ? `Paper: ${[paper_number, paper_title].filter(Boolean).join(" - ")}`
        : "",
      `Course hierarchy: has_groups=${has_groups ? "yes" : "no"}, has_papers=${has_papers ? "yes" : "no"}`,
    ].filter(Boolean);

    const instruction =
      mode === "subjects"
        ? `Suggest 6-10 concise subject/topic names appropriate for the given context.`
        : `Suggest 4-8 paper titles that would appropriately subdivide this level/group.`;

    const formatHint =
      mode === "subjects"
        ? `Return ONLY a plain JSON array of subject names.\nExample: ["Accounting", "Corporate Law"]`
        : `Return ONLY a plain JSON array of paper titles.\nExample: ["Advanced Accounting", "Corporate & Other Laws"]`;

    const prompt = `
You are helping design an academic curriculum tree.

Context:
${contextLines.join("\n")}

Task:
${instruction}

Rules:
- Be specific and aligned with the above context.
- Avoid duplicates.
- Keep titles concise and professional.
- ${formatHint}
`;

    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.3,
      messages: [{ role: "user", content: prompt }],
    });

    // Clean up possible ```json fences
    let raw = completion.choices[0]?.message?.content?.trim() || "[]";
    raw = raw.replace(/```json/i, "").replace(/```/g, "").trim();

    let items: string[];
    try {
      items = JSON.parse(raw);
      if (!Array.isArray(items)) throw new Error("Not an array");
      items = items.map((s) => String(s).trim()).filter(Boolean);
    } catch {
      // fallback split
      items = raw
        .replace(/[\[\]]/g, "")
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    }

    return NextResponse.json({ mode, items });
  } catch (err: any) {
    console.error("AI suggest error:", err);
    return NextResponse.json({ error: err.message ?? "AI error" }, { status: 500 });
  }
}
