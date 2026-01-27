import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: Request) {
  try {
    const {
      question_id,
      paper_id,
      subject_id,
      analysis_text,
      topics_json,
      concept_snippets
    } = await req.json();

    const { data, error } = await supabase
      .from("pyp_analysis")
      .upsert(
        {
          question_id,
          paper_id,
          subject_id,
          analysis_text,
          topics_json, // topics/subtopics/concepts
          concept_snippets, // new field for extracted snippets
          updated_at: new Date()
        },
        { onConflict: "question_id" }
      );

    if (error) {
      console.error("ANALYSE SAVE ERROR:", error.message);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    console.error("🔥 ANALYSE SAVE EXCEPTION:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
