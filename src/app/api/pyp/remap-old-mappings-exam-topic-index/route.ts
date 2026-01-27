import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";




export async function POST(req: Request) {
  try {
    // 1. Get first 5 old mappings needing remap
    const { data: oldMappings, error: oldErr } = await supabase
      .from("exam_topic_index")
      .select("id, topic_name, subtopic_name, concept_name, topic_id, subtopic_id, concept_id, chapter_id")
      .or("topic_id.is.null,subtopic_id.is.null,concept_id.is.null");
    if (oldErr) throw oldErr;

    const updates = [];
    const manual = [];

    for (const m of oldMappings) {
      // Step 1: Fetch chapter by id only (no chapter_name in exam_topic_index)
      let chapterId = m.chapter_id;
      let chapterRow = null;
      if (!chapterId) {
        console.log('[REMAP DEBUG] No chapter_id found for mapping:', m);
        manual.push({ ...m, reason: "No chapter_id found" });
        continue;
      }
      // Step 2: Fetch all nodes for this chapter
      const { data: nodes, error: nodesErr } = await supabase
        .from("chapter_tree")
        .select("id, node_type, title, chapter_id")
        .eq("chapter_id", chapterId);
      if (nodesErr) throw nodesErr;

      // Step 3: Match topic, subtopic, concept by name and node_type
      const topicMatch = m.topic_name
        ? nodes.find(n => n.node_type === "topic" && n.title === m.topic_name)
        : null;
      const subtopicMatch = m.subtopic_name
        ? nodes.find(n => n.node_type === "subtopic" && n.title === m.subtopic_name)
        : null;
      const conceptMatch = m.concept_name
        ? nodes.find(n => n.node_type === "concept" && n.title === m.concept_name)
        : null;

      // ...removed detailed logs...

      // Step 5: Prepare update or manual review
      // Treat as matched if concept is matched, regardless of topic/subtopic presence
      if (conceptMatch) {
        updates.push({
          id: m.id,
          topicId: topicMatch?.id || m.topic_id,
          subtopicId: subtopicMatch?.id || m.subtopic_id,
          conceptId: conceptMatch?.id || m.concept_id,
        });
      } else {
        manual.push({
          ...m,
          topicMatch,
          subtopicMatch,
          conceptMatch,
          chapter_id: chapterId,
        });
      }
    }

    // 6. Bulk update (optional, can comment out for dry run)
    for (const u of updates) {
      await supabase
        .from("exam_topic_index")
        .update({
          topic_id: u.topicId,
          subtopic_id: u.subtopicId,
          concept_id: u.conceptId,
        })
        .eq("id", u.id);
    }

    return NextResponse.json({ success: true, updated: updates.length, manual });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
