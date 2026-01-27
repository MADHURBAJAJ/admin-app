import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

type Mapping = { topic?: string | null; subtopic?: string | null; concept?: string | null; topic_id?: string | null; subtopic_id?: string | null; concept_id?: string | null };

type ReqBody = {
  question_id: string;
  paper_id: string; // pyp_paper_id
  mappings: Record<string, (Mapping & { node_id?: string | null })[]>; // chapterString -> mappings; optional node_id
  source?: string;
  exam_session?: string;
};

export async function POST(req: Request) {
  try {
    const body: ReqBody = await req.json();
    const { question_id, paper_id, mappings, source = "PYP", exam_session = "Unknown" } = body;

    if (!question_id || !paper_id || !mappings || typeof mappings !== "object") {
      return NextResponse.json({ error: "question_id, paper_id and mappings are required" }, { status: 400 });
    }

    // Resolve curriculum mapping
    const { data: pypMeta, error: pErr } = await supabase
      .from("pyp_papers")
      .select("paper_id, subject_id")
      .eq("id", paper_id)
      .maybeSingle();

    if (pErr || !pypMeta) return NextResponse.json({ error: "Failed to resolve pyp paper" }, { status: 400 });

    const curriculumPaperId = pypMeta.paper_id || null;
    const curriculumSubjectId = pypMeta.subject_id || null;

    const results: { saved: any[]; skipped: any[] } = { saved: [], skipped: [] };

    for (const chapterStr of Object.keys(mappings)) {
      const entries = mappings[chapterStr] || [];

      // derive chapter name by stripping leading numbering
      const chapterName = String(chapterStr).replace(/^\s*\d[\d\.]*\s+/, "").trim();

      // find chapter in DB
      let { data: chapters } = await supabase.from("chapters").select("id, chapter_name").eq("chapter_name", chapterName).limit(1);
      if (!chapters || chapters.length === 0) {
        const like = `%${chapterName.replace(/%/g, "\\%")}%`;
        const { data } = await supabase.from("chapters").select("id, chapter_name").ilike("chapter_name", like).limit(1);
        chapters = data || [];
      }

      if (!chapters || chapters.length === 0) {
        results.skipped.push({ chapter: chapterStr, reason: "chapter not found" });
        continue;
      }

      const chapterId = chapters[0].id;

      // load chapter_tree titles for this chapter to validate concepts
      const { data: treeRows } = await supabase.from("chapter_tree").select("id, title").eq("chapter_id", chapterId);
      const nodeTitles = (treeRows || []).map((r: any) => (r.title || "").trim().toLowerCase());


      for (const map of entries) {
    const topic = map.topic ?? null;
    const subtopic = map.subtopic ?? null;
    let concept = map.concept ?? null;
    const topic_id = map.topic_id ?? null;
    const subtopic_id = map.subtopic_id ?? null;
    const concept_id = map.concept_id ?? (map.node_id ?? null);

        if (!concept && !concept_id) {
          results.skipped.push({ chapter: chapterStr, mapping: map, reason: "concept not provided" });
          continue;
        }

        // If concept_id provided, validate and resolve title
        if (concept_id) {
          const { data: nodeRow } = await supabase.from("chapter_tree").select("id, title, chapter_id").eq("id", concept_id).limit(1).maybeSingle();
          if (!nodeRow) {
            results.skipped.push({ chapter: chapterStr, mapping: map, reason: `concept_id ${concept_id} not found` });
            continue;
          }
          if (nodeRow.chapter_id !== chapterId) {
            results.skipped.push({ chapter: chapterStr, mapping: map, reason: `concept_id ${concept_id} does not belong to chapter` });
            continue;
          }
          concept = nodeRow.title;
        }

        const found = nodeTitles.includes(String(concept).trim().toLowerCase());
        if (!found) {
          results.skipped.push({ chapter: chapterStr, mapping: map, reason: "concept not found in chapter_tree" });
          continue;
        }


        // insert into exam_topic_index
        const { data: saved, error: insertErr } = await supabase
          .from("exam_topic_index")
          .insert({
            question_id,
            paper_id,
            chapter_id: chapterId,
            curriculum_paper_id: curriculumPaperId,
            curriculum_subject_id: curriculumSubjectId,
            topic_name: topic,
            subtopic_name: subtopic,
            concept_name: concept,
            topic_id: topic_id ?? null,
            subtopic_id: subtopic_id ?? null,
            concept_id: concept_id ?? null,
            unmatched: false,
            source,
            exam_session,
          })
          .select()
          .single();

        if (insertErr) {
          results.skipped.push({ chapter: chapterStr, mapping: map, reason: insertErr.message });
          continue;
        }

        results.saved.push(saved);
      }
    }

    return NextResponse.json({ success: true, results });
  } catch (err: any) {
    console.error("save-mappings error:", err);
    return NextResponse.json({ error: err.message ?? "Unexpected error" }, { status: 500 });
  }
}
