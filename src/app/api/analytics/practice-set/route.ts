// src/app/api/analytics/practice-set/route.ts
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

type PracticeRequest = {
  subjectId?: string | null;
  paperId?: string | null;
  chapterName?: string | null;
  topicName?: string | null;
  conceptName?: string | null;
  limit?: number;
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as PracticeRequest;
    const {
      subjectId = null,
      paperId = null,
      chapterName = null,
      topicName = null,
      conceptName = null,
      limit = 10,
    } = body;

    console.log("[practice-set][request]", {
      subjectId,
      paperId,
      chapterName,
      topicName,
      conceptName,
      limit,
    });

    if (!conceptName) {
      return NextResponse.json(
        { error: "conceptName is required" },
        { status: 400 }
      );
    }

    // 1) Look up node / concept identifier in analytics_questions for this concept/topic/chapter/paper/subject.
    // NOTE: The table currently does NOT have a node_id column (see error 42703),
    // so we fall back to using concept_name itself as the identifier that will
    // match pyp_generated_questions.node_name.
    let lookup = supabase
      .from("analytics_questions")
      .select("concept_name")
      .eq("concept_name", conceptName)
      .limit(1);

    if (topicName) {
      lookup = lookup.eq("topic_name", topicName);
    }
    if (chapterName) {
      lookup = lookup.eq("chapter_name", chapterName);
    }
    if (paperId) {
      lookup = lookup.eq("paper_id", paperId);
    }
    if (subjectId) {
      lookup = lookup.eq("subject_id", subjectId);
    }

    const { data: analyticsRows, error: analyticsErr } = await lookup;
    console.log("[practice-set][analytics lookup]", {
      rows: analyticsRows,
      analyticsErr,
    });

    if (analyticsErr) {
      console.error("practice-set analytics lookup error:", analyticsErr.message);
      return NextResponse.json({ error: analyticsErr.message }, { status: 500 });
    }

    // For now, use conceptName / concept_name as the identifier that will match
    // pyp_generated_questions.node_name. If we later add a real node_id column
    // to analytics_questions we can swap this back to node_id.
    const conceptIdentifier = (analyticsRows?.[0] as { concept_name?: string } | undefined)?.concept_name ?? conceptName;
    if (!conceptIdentifier) {
      console.warn("[practice-set] No concept identifier found in analytics_questions", {
        conceptName,
        topicName,
        chapterName,
        paperId,
        subjectId,
      });
      return NextResponse.json(
        { error: "No concept found for this filter in analytics_questions" },
        { status: 404 }
      );
    }

    // 2) Fetch generated questions from pyp_generated_questions for that node_id
    let query = supabase
      .from("pyp_generated_questions")
      .select(
        "id, node_id, question_text, type, attempt_label, paper_id, subject_id, generated_at, metadata, node_name"
      )
      // Match on node_name instead of node_id because analytics_questions
      // currently has no node_id column. We assume node_name stores the
      // same concept name as analytics_questions.concept_name.
      .eq("node_name", conceptIdentifier);

    if (paperId) {
      query = query.eq("paper_id", paperId);
    } else if (subjectId) {
      query = query.eq("subject_id", subjectId);
    }

    const { data, error } = await query;
    console.log("[practice-set][generated lookup]", {
      rows: data,
      genErr: error,
    });

    if (error) {
      console.error("practice-set pyp_generated_questions error:", error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const rows = data ?? [];
    if (!rows.length) {
      console.warn("[practice-set] No generated questions for concept", { conceptIdentifier });
      return NextResponse.json({ questions: [], total_available: 0 });
    }

    const shuffled = [...rows].sort(() => Math.random() - 0.5);
    const chosen = shuffled.slice(0, limit);

    console.log("[practice-set][response]", {
      total_available: rows.length,
      returned: chosen.length,
    });

    return NextResponse.json({
      total_available: rows.length,
      returned: chosen.length,
      questions: chosen.map((row: {
        id: string;
        node_id: string;
        question_text: string;
        type: string;
        attempt_label: string | null;
        paper_id: string | null;
        subject_id: string | null;
        generated_at: string | null;
        metadata: unknown;
        node_name: string | null;
      }) => ({
        id: row.id,
        question_no: row.node_name ?? row.id,
        question: row.question_text,
        marks: null,
        attempt: row.attempt_label,
        chapter_name: null,
        topic_name: null,
        concept_name: row.node_name,
      })),
    });
  } catch (err) {
    console.error("practice-set server error:", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Unknown error" }, { status: 500 });
  }
}
