import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// POST /api/pyp/manual-map
// Body: { queryId, chapterId, topicId, subtopicId, conceptId }
export async function POST(req: NextRequest) {
  try {
    const { queryId, chapterId, topicId, subtopicId, conceptId } = await req.json();
    if (!queryId || !chapterId || !conceptId) {
      return NextResponse.json({ error: "Missing required fields (queryId, chapterId, conceptId)" }, { status: 400 });
    }

    // Fetch node names from chapter_tree for selected IDs
    async function getNodeTitle(id: string | null) {
      if (!id) return null;
      const { data } = await supabase.from("chapter_tree").select("title").eq("id", id).maybeSingle();
      return data?.title ?? null;
    }
    const topicName = await getNodeTitle(topicId ?? null);
    const subtopicName = await getNodeTitle(subtopicId ?? null);
    const conceptName = await getNodeTitle(conceptId);

    // Overwrite mapping with only new node names/IDs
    const { error } = await supabase
      .from("exam_topic_index")
      .update({
        chapter_id: chapterId,
        topic_id: topicId ?? null,
        subtopic_id: subtopicId ?? null,
        concept_id: conceptId,
        topic_name: topicName,
        subtopic_name: subtopicName,
        concept_name: conceptName,
        // Optionally: orphaned: false
      })
      .eq("id", queryId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
