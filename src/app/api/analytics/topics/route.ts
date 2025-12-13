// src/app/api/analytics/topics/route.ts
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
    const chapter = url.searchParams.get("chapter"); // optional
    const source = url.searchParams.get("source");   // optional

    let query = supabase
      .from("exam_topic_index")
      .select("question_id, chapters, topics, exam_session, source")
      .eq("subject", subject);

    if (chapter) {
      // filter where chapters contains this chapter
      query = query.contains("chapters", [chapter]);
    }
    if (source) {
      query = query.eq("source", source);
    }

    const { data, error } = await query;

    if (error) {
      console.error("topics analytics error:", error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    type TopicStat = {
      topic: string;
      chapters: Set<string>;
      question_ids: Set<string>;
      sources: Set<string>;
      sessions: Set<string>;
      total_hits: number;
    };

    const map = new Map<string, TopicStat>();

    (data || []).forEach((row) => {
      const topics: string[] = row.topics || [];
      const chaptersRow: string[] = row.chapters || [];
      const qid: string = row.question_id;
      const sess: string = row.exam_session || "";
      const src: string = row.source || "";

      topics.forEach((t) => {
        if (!t) return;
        if (!map.has(t)) {
          map.set(t, {
            topic: t,
            chapters: new Set<string>(),
            question_ids: new Set<string>(),
            sources: new Set<string>(),
            sessions: new Set<string>(),
            total_hits: 0,
          });
        }
        const entry = map.get(t)!;
        entry.total_hits += 1;
        chaptersRow.forEach((ch) => ch && entry.chapters.add(ch));
        entry.question_ids.add(qid);
        if (src) entry.sources.add(src);
        if (sess) entry.sessions.add(sess);
      });
    });

    const topics = Array.from(map.values())
      .map((t) => ({
        topic: t.topic,
        total_hits: t.total_hits,
        total_questions: t.question_ids.size,
        chapters: Array.from(t.chapters),
        sources: Array.from(t.sources),
        sessions: Array.from(t.sessions),
      }))
      .sort((a, b) => b.total_hits - a.total_hits);

    return NextResponse.json({
      subject,
      chapter: chapter ?? null,
      count: topics.length,
      topics,
    });
  } catch (err: any) {
    console.error("topics analytics server error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
