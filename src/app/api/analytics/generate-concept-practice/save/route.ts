import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabaseServer";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      node_id,
      paper_id,
      subject_id,
      attempt,
      type,
      question_types,
      questions,
    } = body || {};

    if (!node_id || !paper_id || !attempt || !Array.isArray(questions) || questions.length === 0) {
      return NextResponse.json(
        { success: false, error: "Missing required fields for save." },
        { status: 400 }
      );
    }

    const insertRows = questions.map((q: string) => ({
      node_id,
      question_text: q,
      type,
      attempt_label: attempt,
      paper_id,
      subject_id,
      generated_by: "ai",
      metadata: question_types ? { question_types } : null,
    }));

    const { error, data } = await supabase
      .from("pyp_generated_questions")
      .insert(insertRows)
      .select();

    if (error) {
      return NextResponse.json(
        { success: false, error: "Failed to save generated questions", detail: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, saved: data });
  } catch (err: any) {
    console.error("generate-concept-practice/save error:", err);
    return NextResponse.json(
      { success: false, error: err?.message || "Server error" },
      { status: 500 }
    );
  }
}
