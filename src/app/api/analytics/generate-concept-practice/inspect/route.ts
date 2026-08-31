import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabaseServer";

function normalizeAttemptLabel(label: string | null | undefined): string {
  if (!label) return "";
  return String(label)
    .trim()
    .toLocaleLowerCase()
    .replace(/[._,]/g, " ")
    .replace(/[\-/]+/g, " ")
    .replace(/\battempt\b|\bsession\b|\bexam\b/g, " ")
    .replace(/\bsept\b/g, "september")
    .replace(/\bsep\b/g, "september")
    .replace(/\s+/g, " ")
    .trim();
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { subjectId, paperId, attempt } = body || {};

    if (!attempt || (!subjectId && !paperId)) {
      return NextResponse.json(
        { success: false, error: "subjectId or paperId and attempt are required" },
        { status: 400 }
      );
    }

    const targetAttempt = normalizeAttemptLabel(attempt);

    let paperIdToUse: string | null = null;

    if (paperId) {
      const { data: papers, error: pErr } = await supabase
        .from("pyp_papers")
        .select("id, paper_id, attempt_label")
        .eq("paper_id", paperId);

      if (pErr) {
        return NextResponse.json({ success: false, error: pErr.message }, { status: 500 });
      }

      const list = (papers || []) as Array<{ id: string; attempt_label: string }>;
      const exact = list.filter((p) => normalizeAttemptLabel(p.attempt_label) === targetAttempt);
      if (exact.length > 0) {
        paperIdToUse = exact[0].id;
      }

      if (!paperIdToUse) {
        return NextResponse.json(
          { success: false, error: "No matching PYP found for this attempt under the selected paper." },
          { status: 404 }
        );
      }
    } else if (subjectId) {
      const { data: papers, error: pErr } = await supabase
        .from("pyp_papers")
        .select("id, subject_id, attempt_label")
        .eq("subject_id", subjectId);

      if (pErr) {
        return NextResponse.json({ success: false, error: pErr.message }, { status: 500 });
      }

      const list = (papers || []) as Array<{ id: string; attempt_label: string }>;
      const exact = list.filter((p) => normalizeAttemptLabel(p.attempt_label) === targetAttempt);
      if (exact.length > 0) {
        paperIdToUse = exact[0].id;
      }

      if (!paperIdToUse) {
        return NextResponse.json(
          { success: false, error: "No matching PYP found for this attempt under the selected subject." },
          { status: 404 }
        );
      }
    }

    const { data: questions, error: qErr } = await supabase
      .from("pyp_questions")
      .select("id, question_number, question_text, marks, question_order")
      .eq("pyp_paper_id", paperIdToUse as any)
      .order("question_order", { ascending: true });

    if (qErr) {
      return NextResponse.json({ success: false, error: qErr.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, questions: questions || [], pyp_paper_id: paperIdToUse });
  } catch (err: any) {
    console.error("generate-concept-practice/inspect error:", err);
    return NextResponse.json({ success: false, error: err?.message || "Server error" }, { status: 500 });
  }
}
