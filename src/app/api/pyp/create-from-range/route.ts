export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const {
      pyp_paper_id,
      question_number,
      start_line,
      end_line,
      marks,
    } = body || {};

    // ------------------------------------------------------
    // 1️⃣ VALIDATION
    // ------------------------------------------------------
    if (
      !pyp_paper_id ||
      !question_number ||
      typeof start_line !== "number" ||
      typeof end_line !== "number"
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Missing required fields (pyp_paper_id, question_number, start_line, end_line)",
        },
        { status: 400 }
      );
    }

    if (start_line < 1 || end_line < 1 || start_line > end_line) {
      return NextResponse.json(
        { success: false, error: "Invalid line range" },
        { status: 400 }
      );
    }

    // ------------------------------------------------------
    // 2️⃣ LOAD RECONSTRUCTED PAPER (SINGLE SOURCE OF TRUTH)
    // ------------------------------------------------------
    const { data: paper, error: paperErr } = await supabase
      .from("pyp_papers")
      .select("reconstructed_text")
      .eq("id", pyp_paper_id)
      .single();

    if (paperErr || !paper?.reconstructed_text) {
      return NextResponse.json(
        { success: false, error: "Reconstructed paper not found" },
        { status: 404 }
      );
    }

    const lines = paper.reconstructed_text.split("\n");

    if (start_line > lines.length || end_line > lines.length) {
      return NextResponse.json(
        { success: false, error: "Line range exceeds text length" },
        { status: 400 }
      );
    }

    // ------------------------------------------------------
    // 3️⃣ EXTRACT VERBATIM QUESTION (NO AI, NO MODIFICATION)
    // ------------------------------------------------------
    const raw_chunk = lines
      .slice(start_line - 1, end_line)
      .join("\n");

    if (!raw_chunk.trim()) {
      return NextResponse.json(
        { success: false, error: "Selected range is empty" },
        { status: 400 }
      );
    }

    // ------------------------------------------------------
    // 4️⃣ DETERMINE NEXT QUESTION ORDER
    // ------------------------------------------------------
    const { data: maxRow } = await supabase
      .from("pyp_questions")
      .select("question_order")
      .eq("pyp_paper_id", pyp_paper_id)
      .order("question_order", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrder = (maxRow?.question_order ?? 0) + 1;

    // ------------------------------------------------------
    // 5️⃣ INSERT INTO pyp_questions
    // ------------------------------------------------------
    const { data: inserted, error: insertErr } = await supabase
      .from("pyp_questions")
      .insert({
        pyp_paper_id,
        question_number,
        question_order: nextOrder,
        question_text: raw_chunk,  // display + answer source
        display_text: raw_chunk,   // verbatim display
        raw_chunk,
        line_range: `[${start_line},${end_line}]`,
        char_range: null,
        marks: marks ?? null,
      })
      .select()
      .single();

    if (insertErr) {
      console.error("❌ INSERT ERROR:", insertErr);
      throw insertErr;
    }

    // ------------------------------------------------------
    // 6️⃣ SUCCESS
    // ------------------------------------------------------
    return NextResponse.json({
      success: true,
      question: inserted,
    });
  } catch (err: any) {
    console.error("💥 CREATE-FROM-RANGE ERROR:", err);

    return NextResponse.json(
      { success: false, error: err.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
