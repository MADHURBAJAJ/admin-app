// src/app/api/analytics/practice-set/route.ts
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

type PracticeRequest = {
  subject: string;
  chapters?: string[];
  topics?: string[];
  limit?: number;
  source?: string;        // PYP / RTP / MTP
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as PracticeRequest;
    const {
      subject,
      chapters = [],
      topics = [],
      limit = 10,
      source,
    } = body;

    if (!subject) {
      return NextResponse.json(
        { error: "subject is required" },
        { status: 400 }
      );
    }

    // 1) Fetch matching exam_topic_index rows
    let query = supabase
      .from("exam_topic_index")
      .select("question_id, chapters, topics")
      .eq("subject", subject);

    if (source) {
      query = query.eq("source", source);
    }

    if (chapters.length > 0) {
      // overlap with selected chapters
      query = query.overlaps("chapters", chapters);
    }

    if (topics.length > 0) {
      query = query.overlaps("topics", topics);
    }

    const { data, error } = await query;

    if (error) {
      console.error("practice-set index error:", error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // 2) Get unique question_ids
    const qidSet = new Set<string>();
    (data || []).forEach((row) => {
      if (row.question_id) qidSet.add(row.question_id);
    });

    const allQuestionIds = Array.from(qidSet);
    if (allQuestionIds.length === 0) {
      return NextResponse.json({ questions: [], total_available: 0 });
    }

    // 3) Shuffle + slice to limit
    const shuffled = [...allQuestionIds].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, limit);

    // 4) Fetch questions
    const { data: questions, error: qErr } = await supabase
      .from("pyp_questions")
      .select(
        "id, pyp_paper_id, question_number, question_text, marks, section, difficulty_level"
      )
      .in("id", chosen);

    if (qErr) {
      console.error("practice-set question fetch error:", qErr.message);
      return NextResponse.json({ error: qErr.message }, { status: 500 });
    }

    return NextResponse.json({
      total_available: allQuestionIds.length,
      returned: questions?.length ?? 0,
      questions: questions ?? [],
    });
  } catch (err: any) {
    console.error("practice-set server error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
