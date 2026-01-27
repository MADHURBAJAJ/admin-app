import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/* ----------------------------------------------------------
   SIMPLE SIMILARITY FUNCTION
----------------------------------------------------------- */
function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  a = a.toLowerCase();
  b = b.toLowerCase();

  const max = Math.max(a.length, b.length);
  let same = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] === b[i]) same++;
  }
  return same / max;
}

/* ----------------------------------------------------------
   TYPES
----------------------------------------------------------- */
type CanonicalRow = {
  topic_name: string | null;
  subtopic_name: string | null;
  concept_name: string | null;
};

/* ----------------------------------------------------------
   API HANDLER
----------------------------------------------------------- */
export async function POST(req: Request) {
  try {
    const body = await req.json();

    let {
      question_id,
      paper_id,       // ⚠️ THIS IS PYP PAPER ID
      subject_id,     // from frontend (we will ignore for structure; use pyp_papers)
      chapters,
      topics,
      subtopics,
      concepts,
      source,
      exam_session,
    } = body;

    console.log("[TOPIC-INDEX] Incoming body:", body);

    if (!question_id || !paper_id) {
      return NextResponse.json(
        { error: "question_id and paper_id (pyp_paper_id) are required" },
        { status: 400 }
      );
    }

    const pypPaperId = paper_id as string;

    /* ----------------------------------------------------------
       0. RESOLVE CURRICULUM PAPER/SUBJECT FROM pyp_papers (Option A)
    ----------------------------------------------------------- */
    const { data: pypMeta, error: pypErr } = await supabase
      .from("pyp_papers")
      .select("paper_id, subject_id")
      .eq("id", pypPaperId)
      .maybeSingle();

    if (pypErr) {
      console.error("[TOPIC-INDEX] pyp_papers lookup error:", pypErr);
      return NextResponse.json(
        { error: "Failed to resolve curriculum mapping from pyp_papers" },
        { status: 500 }
      );
    }

    if (!pypMeta) {
      return NextResponse.json(
        { error: "PYP paper not found in pyp_papers" },
        { status: 400 }
      );
    }

    const curriculumPaperId: string | null = pypMeta.paper_id;
    const curriculumSubjectId: string | null = pypMeta.subject_id;

    // Option A: prefer subject_id, fallback to paper_id
    const effectiveSubjectId = curriculumSubjectId || null;
    const effectivePaperId = curriculumPaperId || null;

    if (!effectiveSubjectId && !effectivePaperId) {
      // No link to structure at all
      return NextResponse.json(
        {
          error:
            "PYP paper is not linked to any curriculum subject or paper. Cannot map topics.",
        },
        { status: 400 }
      );
    }

    /* ----------------------------------------------------------
       1. NORMALISE ARRAYS
    ----------------------------------------------------------- */
    topics = Array.isArray(topics) ? topics : [];
    subtopics = Array.isArray(subtopics) ? subtopics : [];
    concepts = Array.isArray(concepts) ? concepts : [];
    chapters = Array.isArray(chapters) ? chapters : [];

    const aiChapterName = chapters?.[0] ?? "";
    const threshold = 0.75;

    /* ----------------------------------------------------------
       2. LOAD CHAPTERS FROM MASTER TABLE (STRUCTURE)
    ----------------------------------------------------------- */
    let chapterQuery = supabase.from("chapters").select("id, chapter_name");

    if (effectiveSubjectId) {
      chapterQuery = chapterQuery.eq("subject_id", effectiveSubjectId);
    } else if (effectivePaperId) {
      chapterQuery = chapterQuery.eq("paper_id", effectivePaperId);
    }

    const { data: chapterRows, error: chapErr } = await chapterQuery;

    if (chapErr) {
      console.error("[TOPIC-INDEX] Chapter query error:", chapErr);
      return NextResponse.json({ error: chapErr.message }, { status: 500 });
    }

    /* ----------------------------------------------------------
       3. MATCH CHAPTER FUZZY (if AI gave chapter name)
    ----------------------------------------------------------- */
    let bestMatch: { id: string; chapter_name: string } | null = null;
    let bestScore = 0;

    for (const row of chapterRows ?? []) {
      const score = similarity(aiChapterName, row.chapter_name);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = row;
      }
    }

    /* ----------------------------------------------------------
       4. IF NO MATCH → USE/CREATE "unmapped chapter" UNDER STRUCTURE
    ----------------------------------------------------------- */
    /* ----------------------------------------------------------
   4. IF NO MATCH → USE/CREATE "unmapped chapter"
----------------------------------------------------------- */

let finalChapter: { id: string; chapter_name: string } | null = bestMatch;

if (!bestMatch || bestScore < threshold) {
  console.log("[TOPIC-INDEX] No decent chapter match → searching for unmapped");

  // Build filters
  const unmappedFilter: Record<string, any> = {
    chapter_name: "unmapped chapter",
  };
  if (effectivePaperId) unmappedFilter.paper_id = effectivePaperId;
  if (effectiveSubjectId) unmappedFilter.subject_id = effectiveSubjectId;

  // 🔥 FIX: do NOT use maybeSingle() → use limit(1)
  const { data: unmappedRows, error: unmappedErr } = await supabase
    .from("chapters")
    .select("id, chapter_name")
    .match(unmappedFilter)
    .limit(1);

  if (unmappedErr) {
    console.error("[TOPIC-INDEX] Error finding unmapped chapter:", unmappedErr);
  }

  let unmapped = unmappedRows?.[0] || null;

  if (!unmapped) {
    console.log("[TOPIC-INDEX] Creating new unmapped chapter...");

    const insertPayload: Record<string, any> = {
      chapter_name: "unmapped chapter",
    };
    if (effectivePaperId) insertPayload.paper_id = effectivePaperId;
    if (effectiveSubjectId) insertPayload.subject_id = effectiveSubjectId;

    const { data: created, error: createErr } = await supabase
      .from("chapters")
      .insert(insertPayload)
      .select()
      .single();

    if (createErr) {
      console.error("[TOPIC-INDEX] Error creating unmapped chapter:", createErr);
      return NextResponse.json({ error: createErr.message }, { status: 500 });
    }

    unmapped = created;
  }

  finalChapter = unmapped;
}


    if (!finalChapter) {
      console.error("[TOPIC-INDEX] finalChapter is null after fallback");
      return NextResponse.json(
        { error: "Failed resolving chapter" },
        { status: 500 }
      );
    }

    const chapter_id = finalChapter.id;

    /* ----------------------------------------------------------
       5. TRY TO USE CHAPTER_TREE FOR TOPIC/SUBTOPIC/CONCEPT TAGS
       If the chapter tree exists for this chapter, derive topic-subtopic-concept
       triples from the tree and ignore AI-provided topics/subtopics/concepts.
    ----------------------------------------------------------- */
    const { data: treeRows, error: treeErr } = await supabase
      .from("chapter_tree")
      .select("id, parent_id, node_type, title, node_path")
      .eq("chapter_id", chapter_id)
      .order("node_path", { ascending: true });

    if (treeErr) {
      console.error("[TOPIC-INDEX] chapter_tree load error:", treeErr);
      // fall through to existing behavior
    }

    let derivedCombos: { topic: string | null; subtopic: string | null; concept: string | null }[] | null = null;

    if (Array.isArray(treeRows) && treeRows.length > 0) {
      // Build combos by walking ordered nodes. Keep current topic/subtopic state.
      let currentTopic: string | null = null;
      let currentSubtopic: string | null = null;
      derivedCombos = [];

      for (const r of treeRows) {
        const type = r.node_type as string;
        const title = typeof r.title === "string" ? r.title.trim() : null;

        if (type === "topic") {
          currentTopic = title;
          currentSubtopic = null;
        } else if (type === "subtopic") {
          // If no topic exists yet, treat subtopic as under an implicit topic (null)
          currentSubtopic = title;
        } else if (type === "concept") {
          // create combo for this concept with currentTopic/currentSubtopic
          derivedCombos.push({ topic: currentTopic, subtopic: currentSubtopic, concept: title });
        }
      }
    }

    /* ----------------------------------------------------------
       6. LOAD EXISTING CANONICAL NAMES UNDER THIS CHAPTER
    ----------------------------------------------------------- */
    const { data: existingRows, error: existingErr } = await supabase
      .from("exam_topic_index")
      .select("topic_name, subtopic_name, concept_name")
      .eq("chapter_id", chapter_id);

    if (existingErr) {
      console.error("[TOPIC-INDEX] Existing index load error:", existingErr);
      return NextResponse.json(
        { error: existingErr.message },
        { status: 500 }
      );
    }

    const existing = (existingRows || []) as CanonicalRow[];

    function canonical(
      name: string | null,
      type: "topic" | "subtopic" | "concept"
    ) {
      if (!name) return null;

      const field: keyof CanonicalRow =
        type === "topic"
          ? "topic_name"
          : type === "subtopic"
          ? "subtopic_name"
          : "concept_name";

      let best: string | null = null;
      let bestScore = 0;

      for (const row of existing) {
        const val = row[field];
        if (!val) continue;

        const score = similarity(name, val);
        if (score > bestScore) {
          best = val;
          bestScore = score;
        }
      }

      return bestScore >= threshold ? best : name;
    }

    /* ----------------------------------------------------------
       6. BUILD TOPIC/SUBTOPIC/CONCEPT COMBINATIONS
    ----------------------------------------------------------- */
    const combos: {
      topic: string | null;
      subtopic: string | null;
      concept: string | null;
    }[] = [];
    const maxLen = Math.max(
      topics.length,
      subtopics.length,
      concepts.length
    );

    for (let i = 0; i < maxLen; i++) {
      combos.push({
        topic: topics[i] ?? null,
        subtopic: subtopics[i] ?? null,
        concept: concepts[i] ?? null,
      });
    }

    /* ----------------------------------------------------------
       7. INSERT INTO exam_topic_index
           ⭐ ADDING curriculum_paper_id HERE
    ----------------------------------------------------------- */
    const savedRows = [];

    for (const combo of combos) {
      const topic_name = canonical(combo.topic, "topic");
      const subtopic_name = canonical(combo.subtopic, "subtopic");
      const concept_name = canonical(combo.concept, "concept");

      const { data: saved, error: insertErr } = await supabase
        .from("exam_topic_index")
        .insert({
          question_id,
          paper_id: pypPaperId,                 // existing PYP FK
          chapter_id,

          // ⭐ NEW FIELD — CURRICULUM - SUBJECT ID/PAPER ID
          curriculum_paper_id: curriculumPaperId,
          curriculum_subject_id: curriculumSubjectId,

          // preserve your earlier fields as-is
          topic_name,
          subtopic_name,
          concept_name,
          unmatched: finalChapter.chapter_name === "unmapped chapter",
          source,
          exam_session,
        })
        .select()
        .single();

      if (insertErr) {
        console.error("[TOPIC-INDEX] Insert error:", insertErr);
        continue;
      }

      savedRows.push(saved);
    }

    return NextResponse.json({ success: true, data: savedRows });
  } catch (err: any) {
    console.error("🔥 TOPIC INDEX SAVE ERROR:", err);
    return NextResponse.json(
      { error: err.message || "Unknown error" },
      { status: 500 }
    );
  }
}