// =====================================================
// /api/pyp/split/save  — Optimized Save Questions Route
// =====================================================

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY! // MUST use service role
);

// ------------------------------
// Validate & sanitize subparts
// ------------------------------
function normalizeSubparts(subparts: any[]) {
  if (!Array.isArray(subparts)) return [];

  return subparts.map((s, index) => ({
    label: s.label ?? String.fromCharCode(97 + index), // a,b,c...
    text: s.text?.trim() ?? "",
    marks: s.marks ?? null,
  }));
}

// ------------------------------
// Sanitize full question object
// ------------------------------
function normalizeQuestion(q: any, index: number) {
  return {
    pyp_paper_id: q.pyp_paper_id,
    question_number: q.question_number ?? String(index + 1),
    question_order: q.question_order ?? index + 1,
    question_text: q.question_text?.trim() ?? "",
    marks: q.marks ?? null,
    section: q.section ?? null,
    difficulty_level: q.difficulty_level ?? null,
    subparts: normalizeSubparts(q.subparts),
  };
}

// ------------------------------
// POST HANDLER
// ------------------------------
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { paper_id, questions } = body;

    if (!paper_id || !Array.isArray(questions)) {
      return NextResponse.json(
        { error: "paper_id and valid questions[] required" },
        { status: 400 }
      );
    }

    // 1️⃣ CLEAN ALL INPUT QUESTIONS
    const cleanedQuestions = questions.map((q, i) =>
      normalizeQuestion({ ...q, pyp_paper_id: paper_id }, i)
    );

    // 2️⃣ DELETE OLD QUESTIONS
    const { error: deleteErr } = await supabase
      .from("pyp_questions")
      .delete()
      .eq("pyp_paper_id", paper_id);

    if (deleteErr) {
      console.error(deleteErr);
      return NextResponse.json(
        { error: "Failed to delete old questions" },
        { status: 500 }
      );
    }

    // 3️⃣ INSERT CLEANED QUESTIONS
    const { error: insertErr } = await supabase
      .from("pyp_questions")
      .insert(cleanedQuestions);

    if (insertErr) {
      console.error(insertErr);
      return NextResponse.json(
        { error: "Failed to insert new questions" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Questions saved successfully",
      total: cleanedQuestions.length,
    });
  } catch (err: any) {
    console.error("🔥 Save route error:", err);
    return NextResponse.json(
      { error: err.message ?? "Unknown server error" },
      { status: 500 }
    );
  }
}
