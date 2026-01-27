import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const MONTH_MAP: Record<string, string> = {
  jan: "january", january: "january",
  feb: "february", february: "february",
  mar: "march", march: "march",
  apr: "april", april: "april",
  may: "may",
  jun: "june", june: "june",
  jul: "july", july: "july",
  aug: "august", august: "august",
  sep: "september", sept: "september", september: "september",
  oct: "october", october: "october",
  nov: "november", november: "november",
  dec: "december", december: "december",
};

function romanToArabic(token: string): string {
  const map: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5" };
  return map[token] || token;
}

function tokenizeAttempt(s: string): string[] {
  const base = String(s || "").toLowerCase()
    .replace(/[._,]/g, " ")
    .replace(/[\-\/]+/g, " ")
    .replace(/\battempt\b|\bsession\b|\bexam\b|\bmodule\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const rawTokens = base.split(" ").filter(Boolean);
  return rawTokens
    .map(t => MONTH_MAP[t] || t)
    .map(t => romanToArabic(t))
    .filter(Boolean);
}

function normalizeAttemptLabel(s: string): string {
  return tokenizeAttempt(s).join(" ");
}

function scoreAttemptMatch(target: string, candidate: string): number {
  const tks = new Set(tokenizeAttempt(target));
  const cks = new Set(tokenizeAttempt(candidate));
  if (tks.size === 0 || cks.size === 0) return 0;
  let intersect = 0;
  tks.forEach(t => { if (cks.has(t)) intersect++; });
  const exact = normalizeAttemptLabel(target) === normalizeAttemptLabel(candidate) ? 2 : 0;
  const yearRe = /\b(19|20)\d{2}\b/;
  const ty = (target.match(yearRe) || [])[0];
  const cy = (candidate.match(yearRe) || [])[0];
  const yearBonus = ty && cy && ty === cy ? 1 : 0;
  return exact + yearBonus + intersect / Math.max(tks.size, cks.size);
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { subjectId, paperId, attempt } = body || {};
    if ((!subjectId && !paperId) || !attempt) {
      return NextResponse.json({ success: false, error: "Missing subjectId/paperId or attempt" }, { status: 400 });
    }

    const targetAttempt = normalizeAttemptLabel(attempt);
    let paperIdToUse: string | null = null;
    let resolvedAttemptLabel: string | null = null;

    if (paperId) {
      const { data: papersByCurr, error: pErr } = await supabase
        .from("pyp_papers")
        .select("id, attempt_label")
        .eq("paper_id", paperId);
      if (pErr) return NextResponse.json({ success: false, error: pErr.message }, { status: 500 });
      const list = (papersByCurr || []) as Array<{ id: string; attempt_label: string }>;
      const exact = list.filter(p => normalizeAttemptLabel(p.attempt_label) === targetAttempt);
      if (exact.length > 0) {
        paperIdToUse = exact[0].id;
        resolvedAttemptLabel = exact[0].attempt_label;
      } else {
        let best = { id: null as null | string, score: -1, label: null as null | string };
        for (const p of list) {
          const s = scoreAttemptMatch(targetAttempt, p.attempt_label);
          if (s > best.score) best = { id: p.id, score: s, label: p.attempt_label };
        }
        if (best.id && best.score >= 1) {
          paperIdToUse = best.id;
          resolvedAttemptLabel = best.label;
        } else {
          return NextResponse.json({ success: false, error: "No PYP found for this attempt under the selected paper." }, { status: 404 });
        }
      }
    } else if (subjectId) {
      const { data: papers, error: pErr } = await supabase
        .from("pyp_papers")
        .select("id, attempt_label")
        .eq("subject_id", subjectId);
      if (pErr) return NextResponse.json({ success: false, error: pErr.message }, { status: 500 });
      const list = (papers || []) as Array<{ id: string; attempt_label: string }>;
      const exact = list.filter(p => normalizeAttemptLabel(p.attempt_label) === targetAttempt);
      if (exact.length > 0) {
        paperIdToUse = exact[0].id;
        resolvedAttemptLabel = exact[0].attempt_label;
      } else {
        let best = { id: null as null | string, score: -1, label: null as null | string };
        for (const p of list) {
          const s = scoreAttemptMatch(targetAttempt, p.attempt_label);
          if (s > best.score) best = { id: p.id, score: s, label: p.attempt_label };
        }
        if (best.id && best.score >= 1) {
          paperIdToUse = best.id;
          resolvedAttemptLabel = best.label;
        } else {
          return NextResponse.json({ success: false, error: "No PYP found for this attempt under the selected subject." }, { status: 404 });
        }
      }
    }

    const { data: questions, error: qErr } = await supabase
      .from("pyp_questions")
      .select("id, question_number, marks")
      .eq("pyp_paper_id", paperIdToUse!)
      .order("question_order", { ascending: true });

    if (qErr) return NextResponse.json({ success: false, error: qErr.message }, { status: 500 });

    return NextResponse.json({
      success: true,
      paper_id: paperIdToUse,
      attempt_label: resolvedAttemptLabel,
      questions: (questions || []).map((q: any) => ({ id: q.id, question_number: q.question_number, marks: q.marks })),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || "Server error" }, { status: 500 });
  }
}
