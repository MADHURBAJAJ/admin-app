// src/app/api/analytics/chapters/route.ts
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const subject = url.searchParams.get("subject") || "Financial Reporting";
    const source = url.searchParams.get("source");        // optional: PYP/RTP/MTP
    const examSession = url.searchParams.get("session");  // optional: May 2024 etc.

    // 1) Fetch all topic index rows for this subject (filter by source/session if passed)
    let query = supabase
      .from("exam_topic_index")
      .select("question_id, chapters, exam_session, created_at")
      .eq("subject", subject);

    if (source) query = query.eq("source", source);
    if (examSession) query = query.eq("exam_session", examSession);

    const { data, error } = await query;

    if (error) {
      console.error("chapter analytics error:", error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 2) Aggregate in Node
    type ChapterStat = {
      chapter: string;
      total_hits: number;          // total occurrences
      question_ids: Set<string>;   // distinct questions
      sessions: Set<string>;
      last_seen_at: string | null;
    };

    const map = new Map<string, ChapterStat>();

    (data || []).forEach((row) => {
      const chapters: string[] = row.chapters || [];
      const qid: string = row.question_id;
      const sess: string = row.exam_session || "";
      const createdAt: string = row.created_at;

      chapters.forEach((ch) => {
        if (!ch) return;
        if (!map.has(ch)) {
          map.set(ch, {
            chapter: ch,
            total_hits: 0,
            question_ids: new Set<string>(),
            sessions: new Set<string>(),
            last_seen_at: null,
          });
        }
        const entry = map.get(ch)!;
        entry.total_hits += 1;
        entry.question_ids.add(qid);
        if (sess) entry.sessions.add(sess);
        if (!entry.last_seen_at || createdAt > entry.last_seen_at) {
          entry.last_seen_at = createdAt;
        }
      });
    });

    const chapters = Array.from(map.values())
      .map((c) => ({
        chapter: c.chapter,
        total_hits: c.total_hits,
        total_questions: c.question_ids.size,
        sessions: Array.from(c.sessions),
        last_seen_at: c.last_seen_at,
      }))
      .sort((a, b) => b.total_hits - a.total_hits);

    return NextResponse.json({
      subject,
      count: chapters.length,
      chapters,
    });
  } catch (err: any) {
    console.error("chapter analytics server error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
