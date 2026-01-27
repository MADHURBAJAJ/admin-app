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

For each concept or topic you identify, EXTRACT the exact part(s) of the question that test that concept or topic. List these as:

Extracted Snippets:
• concept/topic: <name>
  snippet: <exact part of the question>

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
    const body = await req.json();
    const question = body.question as string | undefined;
    const questionId = body.question_id as string | undefined;

    if (!question || typeof question !== "string") {
      return NextResponse.json(
        { error: "question (string) is required" },
        { status: 400 }
      );
    }

    let aiText = "";

    try {
      let promptText = buildPrompt(question);

      // If a question_id was provided, try to fetch chapter_tree context and append it
      if (questionId) {
        try {
          // minimal helper functions replicated here to avoid cross-file imports
          function similarity(a: string, b: string) {
            if (!a || !b) return 0;
            a = a.toLowerCase();
            b = b.toLowerCase();
            const max = Math.max(a.length, b.length);
            let same = 0;
            for (let i = 0; i < Math.min(a.length, b.length); i++) {
              if (a[i] === b[i]) same++;
            }
            return same / max;
          }

          // fetch question to get pyp_paper_id and text
          const supabase = (await import("@supabase/supabase-js")).createClient(
            process.env.NEXT_PUBLIC_SUPABASE_URL!,
            process.env.SUPABASE_SERVICE_ROLE_KEY!
          );

          const { data: qrow } = await supabase
            .from("pyp_questions")
            .select("question_text, pyp_paper_id")
            .eq("id", questionId)
            .maybeSingle();

          if (qrow && qrow.pyp_paper_id) {
            const { data: pmeta } = await supabase
              .from("pyp_papers")
              .select("paper_id, subject_id")
              .eq("id", qrow.pyp_paper_id)
              .maybeSingle();

            if (pmeta) {
              let chapterQuery = supabase.from("chapters").select("id, chapter_name");
              if (pmeta.subject_id) chapterQuery = chapterQuery.eq("subject_id", pmeta.subject_id);
              else if (pmeta.paper_id) chapterQuery = chapterQuery.eq("paper_id", pmeta.paper_id);

              const { data: chapterRows } = await chapterQuery;
              const chapters = chapterRows || [];
              if (chapters.length) {
                let best: any = null;
                let bestScore = 0;
                const qtext = (qrow.question_text || "").slice(0, 2000);
                for (const c of chapters) {
                  const score = similarity(qtext, c.chapter_name || "");
                  if (score > bestScore) { bestScore = score; best = c; }
                }

                if (best && bestScore >= 0.25) {
                  const { data: treeRows } = await supabase
                    .from("chapter_tree")
                    .select("id, parent_id, node_type, title, node_path")
                    .eq("chapter_id", best.id)
                    .order("node_path", { ascending: true });

                  if (treeRows && treeRows.length) {
                    const lines = (treeRows as any[]).slice(0, 200).map((r) => {
                      const t = (r.title || "").replace(/\s+/g, " ").trim();
                      return `${r.node_path} [${r.node_type}] ${t}`;
                    });
                    let listing = lines.join("\n");
                    if (listing.length > 1500) listing = listing.slice(0, 1500) + "...";
                    promptText += `\n\nCHAPTER TREE CONTEXT:\nChapter: ${best.chapter_name} (id:${best.id})\n${listing}\n`;
                  }
                }
              }
            }
          }
        } catch (err) {
          console.warn("Could not attach chapter tree context:", err);
        }
      }

      const response = await client.responses.create({
        model: "gpt-4.1",
        input: promptText,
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
