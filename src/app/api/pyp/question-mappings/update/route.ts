import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";

export async function POST(req: Request) {
  const { id, topicId, subtopicId, conceptId } = await req.json();
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const { error } = await supabase
    .from("pyp_question_mappings")
    .update({
      chapter_tree_topic_id: topicId || null,
      chapter_tree_subtopic_id: subtopicId || null,
      chapter_tree_concept_id: conceptId || null,
    })
    .eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
