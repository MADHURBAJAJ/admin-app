// ============================================================================
// AI MAPPING ENGINE V4.7 — Semantic Chapter Guess + Optional Tree Mapping
// ============================================================================

import { NextResponse } from "next/server";
import OpenAI from "openai";
import { supabase } from "@/lib/supabaseClient";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

/* --------------------------------------------------------------------------
   Prompt builder — uses chapter list + optional tree
--------------------------------------------------------------------------- */

function buildPrompt(
  question: string,
  chapters: { id: string; chapter_name: string }[],
  tree: any[]
): string {
  const chapterListing =
    chapters.length > 0
      ? chapters
          .map((c) => `- ${c.chapter_name} (id:${c.id})`)
          .join("\n")
      : "None available";

  const treeListing =
    tree.length > 0
      ? tree
          .map(
            (n: any) =>
              `- [${n.node_type}] ${n.title} (id:${n.id}, chapter_id:${n.chapter_id}) — ${
                n.summary ?? ""
              }`
          )
          .join("\n")
      : "No detailed tree nodes are available. You may leave all node ids as null.";

  return `
You are an expert CA faculty mapping a question to:
- the best CHAPTER from the book
- the Topic → Subtopic → Concept hierarchy (optionally mapped to given tree nodes)

CHAPTER LIST:
${chapterListing}

CHAPTER-TREE NODES (may be empty):
${treeListing}

QUESTION:
${question}

TASK:
Return STRICT JSON only, with this shape:

{
  "chapter": { "id": "uuid-or-null", "title": "string|null", "weight": 0.0 },
  "topic": { "id": "uuid-or-null", "title": "string|null", "weight": 0.0 },
  "subtopics": [
    { "id": "uuid-or-null", "title": "string|null", "weight": 0.0 }
  ],
  "concepts": [
    { "id": "uuid-or-null", "title": "string|null", "weight": 0.0 }
  ],
  "labels": ["keyword1","keyword2"]
}

Rules:
- "chapter.id" must be either:
    • one of the ids from CHAPTER LIST, or
    • null if you are unsure.
- "chapter.title" should be the human-readable chapter name (or null).
- For topic/subtopics/concepts:
    • "id" must be either one of the ids from CHAPTER-TREE NODES, or null.
    • "title" should be a human-readable label (e.g. "Consolidation Accounting").
- Arrays must NEVER be null. Use [] when there is nothing.
- Use weights between 0.0 and 1.0 for confidence.
- If there are no tree nodes, keep all "id" fields as null, but still fill titles.
- Return ONLY JSON, no markdown, no commentary.
`;
}

/* --------------------------------------------------------------------------
   Safe JSON Parse with auto-correction
--------------------------------------------------------------------------- */
function safeParse(raw: string) {
  try {
    return JSON.parse(
      raw
        .replace(/```json/gi, "")
        .replace(/```/g, "")
        .trim()
    );
  } catch (err) {
    console.error("❌ JSON parse failed. Attempting auto-fix…");
    try {
      const repaired = raw
        .replace(/,(\s*[}\]])/g, "$1")
        .replace(/\n/g, " ")
        .trim();
      return JSON.parse(repaired);
    } catch (err2) {
      console.error("❌ JSON auto-fix failed:\n", raw);
      return null;
    }
  }
}

/* --------------------------------------------------------------------------
   Extract safe text from OpenAI response (Responses API)
--------------------------------------------------------------------------- */
function extractText(aiRes: any): string {
  try {
    // New Responses API
    if (aiRes?.output?.length > 0) {
      const msg = aiRes.output.find((o: any) => o.type === "message");
      if (msg && Array.isArray(msg.content)) {
        for (const block of msg.content) {
          if (
            block.type === "output_text" &&
            typeof block.text === "string"
          ) {
            return block.text;
          }
          if (block.type === "text" && typeof block.text === "string") {
            return block.text;
          }
          if (typeof block === "string") {
            return block;
          }
        }
      }
    }

    // Fallback
    if (typeof aiRes?.output_text === "string") {
      return aiRes.output_text;
    }

    const candidate = aiRes?.message?.content?.[0]?.text;
    if (candidate) return candidate;

    return "";
  } catch (err) {
    console.error("🟥 extractText error:", err);
    return "";
  }
}

/* --------------------------------------------------------------------------
   MAIN API HANDLER — V4.7
--------------------------------------------------------------------------- */

export async function POST(req: Request) {
  try {
    const { paper_id, subject_id } = await req.json();

    if (!paper_id) {
      return NextResponse.json(
        { error: "paper_id required" },
        { status: 400 }
      );
    }

    console.log("🚀 AI-MAP V4.7 started for PYP paper:", paper_id);

    // ------------------------------------------------------
    // 0️⃣ Resolve PYP → teaching paper + subject
    // ------------------------------------------------------
    const { data: pypRow, error: pypErr } = await supabase
      .from("pyp_papers")
      .select("paper_id, subject_id")
      .eq("id", paper_id)
      .maybeSingle();

    if (pypErr) throw pypErr;

    let teachingPaperId: string | null = null;
    let teachingSubjectId: string | null = null;

    if (pypRow?.paper_id) {
      teachingPaperId = pypRow.paper_id as string;
      teachingSubjectId =
        (subject_id as string | null) ??
        (pypRow.subject_id as string | null) ??
        null;
      console.log("📚 Resolved teaching paper:", {
        teachingPaperId,
        teachingSubjectId,
      });
    } else {
      // Fallback: treat the given paper_id as teaching paper directly
      teachingPaperId = paper_id as string;
      teachingSubjectId = (subject_id as string | null) ?? null;
      console.warn(
        "⚠️ pyp_papers row not found; treating paper_id as teachingPaperId directly"
      );
    }

    // ------------------------------------------------------
    // 1️⃣ Load chapters for teaching paper / subject
    // ------------------------------------------------------
    let chapQuery = supabase
      .from("chapters")
      .select("id, chapter_name, paper_id, subject_id");

    if (teachingSubjectId) {
      chapQuery = chapQuery.eq("subject_id", teachingSubjectId);
    } else if (teachingPaperId) {
      chapQuery = chapQuery.eq("paper_id", teachingPaperId);
    }

    const chapterRes = await chapQuery;
    if (chapterRes.error) throw chapterRes.error;

    const chapters = (chapterRes.data || []) as {
      id: string;
      chapter_name: string;
      paper_id: string | null;
      subject_id: string | null;
    }[];

    const chapterIdSet = new Set(chapters.map((c) => c.id));

    if (chapters.length === 0) {
      console.warn(
        "⚠ No chapters found for teachingPaperId / subject. AI will still generate topic/subtopic/concept, but ai_chapter_id will likely be null."
      );
    } else {
      console.log("✅ Loaded chapters:", chapters.length);
    }

    // ------------------------------------------------------
    // 2️⃣ Load tree nodes (if any)
    // ------------------------------------------------------
    let tree: any[] = [];
    if (chapters.length > 0) {
      const chapterIds = chapters.map((c) => c.id);
      const treeRes = await supabase
        .from("chapter_tree")
        .select(
          `
          id,
          parent_id,
          chapter_id,
          node_type,
          title,
          summary,
          short_explanation
        `
        )
        .in("chapter_id", chapterIds);

      if (treeRes.error) throw treeRes.error;
      tree = treeRes.data || [];

      if (tree.length === 0) {
        console.warn(
          "⚠ No chapter_tree nodes found. AI will still provide textual suggestions, but no tree-node mappings will be created."
        );
      } else {
        console.log("✅ Loaded tree nodes:", tree.length);
      }
    }

    const validNodeIds = new Set(tree.map((n: any) => n.id));

    // ------------------------------------------------------
    // 3️⃣ Load PYP questions
    // ------------------------------------------------------
    const qRes = await supabase
      .from("pyp_questions")
      .select("*")
      .eq("pyp_paper_id", paper_id)
      .order("question_order", { ascending: true });

    if (qRes.error) throw qRes.error;
    const questions = qRes.data || [];

    console.log("📝 Questions to map:", questions.length);

    // ------------------------------------------------------
    // 4️⃣ Clear old mappings for the teaching paper
    // ------------------------------------------------------
    if (teachingPaperId) {
      await supabase
        .from("pyp_question_mappings")
        .delete()
        .eq("paper_id", teachingPaperId);
      console.log(
        "🧹 Cleared old mappings for teachingPaperId:",
        teachingPaperId
      );
    }

    let mappedCount = 0;

    // ------------------------------------------------------
    // 5️⃣ PROCESS EACH QUESTION
    // ------------------------------------------------------
    for (const q of questions) {
      if (!q.question_text?.trim()) continue;

      console.log(`🔍 Processing Q${q.question_number} (${q.id})…`);

      const prompt = buildPrompt(q.question_text, chapters, tree);

      const aiRes = await client.responses.create({
        model: "gpt-4o-mini-2024-07-18",
        input: prompt,
      });

      console.log(
        "🟪 AI RAW (truncated):",
        JSON.stringify(
          {
            id: (aiRes as any).id,
            model: (aiRes as any).model,
            output_text: (aiRes as any).output_text,
          },
          null,
          2
        )
      );

      const raw = extractText(aiRes);
      console.log("🟩 EXTRACTED TEXT:", raw);

      if (!raw) {
        console.error(`❌ Empty AI response for Q${q.question_number}`);
        continue;
      }

      const parsed = safeParse(raw);
      if (!parsed) {
        console.error(`❌ Parsed JSON is null for Q${q.question_number}`);
        continue;
      }

      // --------------------------------------------------
      // Extract pieces from parsed JSON
      // --------------------------------------------------
      const chapterInfo = parsed.chapter ?? null;
      const topic = parsed.topic ?? null;
      const subtopics = Array.isArray(parsed.subtopics) ? parsed.subtopics : [];
      const concepts = Array.isArray(parsed.concepts) ? parsed.concepts : [];
      const labels = Array.isArray(parsed.labels) ? parsed.labels : [];

      // ---- Resolve chapter_id (semantic + fallback) ----
      let ai_chapter_id: string | null = null;

      // If AI gave a chapter.id, and it's in our chapter set, trust it
      if (
        chapterInfo &&
        chapterInfo.id &&
        typeof chapterInfo.id === "string" &&
        chapterIdSet.has(chapterInfo.id)
      ) {
        ai_chapter_id = chapterInfo.id;
      } else if (chapterInfo && chapterInfo.title) {
        // Fallback: fuzzy match by title (simple contains / case-insensitive)
        const target = String(chapterInfo.title).toLowerCase();
        const candidate = chapters.find((c) =>
          c.chapter_name.toLowerCase().includes(target)
        );
        if (candidate) {
          ai_chapter_id = candidate.id;
        }
      }

      // If still null, we could add more heuristics later (e.g., Ind AS code parsing).
      if (ai_chapter_id) {
        console.log(
          `📌 Q${q.question_number}: AI chapter resolved to ${ai_chapter_id}`
        );
      } else {
        console.log(
          `📌 Q${q.question_number}: AI chapter could not be confidently resolved`
        );
      }

      // ---- Filter subtopics & concepts by valid tree-node ids (if tree exists) ----
      const safeSubs = subtopics.filter(
        (s: any) => s.id && validNodeIds.has(s.id)
      );
      const safeCons = concepts.filter(
        (c: any) => c.id && validNodeIds.has(c.id)
      );

      // ---- Determine ai_tree_node_id (only if we actually have tree nodes) ----
      let ai_tree_node_id: string | null = null;

      if (validNodeIds.size > 0) {
        if (safeCons[0]?.id) ai_tree_node_id = safeCons[0].id;
        else if (safeSubs[0]?.id) ai_tree_node_id = safeSubs[0].id;
        else if (topic?.id && validNodeIds.has(topic.id)) {
          ai_tree_node_id = topic.id;
        }
      }

      // ---- Derive textual topic/subtopic/concept from parsed JSON ----
      const ai_topic: string | null =
        (topic && topic.title) || null;

      let ai_subtopic: string | null = null;
      if (safeSubs[0]?.title) {
        ai_subtopic = safeSubs[0].title;
      } else if (subtopics[0]?.title) {
        ai_subtopic = subtopics[0].title;
      }

      let ai_concept: string | null = null;
      if (safeCons[0]?.title) {
        ai_concept = safeCons[0].title;
      } else if (concepts[0]?.title) {
        ai_concept = concepts[0].title;
      }

      // --------------------------------------------------
      // UPDATE main pyp_questions row
      // --------------------------------------------------
      await supabase
        .from("pyp_questions")
        .update({
          ai_metadata: parsed,
          concept_tags: labels.slice(0, 20),
          ai_topic,
          ai_subtopic,
          ai_concept,
          ai_tree_node_id,
          ai_chapter_id,
        })
        .eq("id", q.id);

      // --------------------------------------------------
      // INSERT tree-node mappings (only if we have tree + teachingPaperId)
      // --------------------------------------------------
      if (teachingPaperId && validNodeIds.size > 0) {
        // Store all node IDs in each mapping row for robust lookups
        const mappings: any[] = [];

        // Topic mapping
        if (topic?.id && validNodeIds.has(topic.id)) {
          mappings.push({
            paper_id: teachingPaperId,
            pyp_question_id: q.id,
            chapter_tree_topic_id: topic.id,
            chapter_tree_subtopic_id: safeSubs[0]?.id || null,
            chapter_tree_concept_id: safeCons[0]?.id || null,
            relation_type: "topic",
            weight: topic.weight ?? 1,
            source: "ai_v4.7",
          });
        }

        // Subtopic mappings
        safeSubs.forEach((s: any) =>
          mappings.push({
            paper_id: teachingPaperId,
            pyp_question_id: q.id,
            chapter_tree_topic_id: topic?.id || null,
            chapter_tree_subtopic_id: s.id,
            chapter_tree_concept_id: safeCons[0]?.id || null,
            relation_type: "subtopic",
            weight: s.weight ?? 1,
            source: "ai_v4.7",
          })
        );

        // Concept mappings
        safeCons.forEach((c: any) =>
          mappings.push({
            paper_id: teachingPaperId,
            pyp_question_id: q.id,
            chapter_tree_topic_id: topic?.id || null,
            chapter_tree_subtopic_id: safeSubs[0]?.id || null,
            chapter_tree_concept_id: c.id,
            relation_type: "concept",
            weight: c.weight ?? 1,
            source: "ai_v4.7",
          })
        );

        if (mappings.length > 0) {
          await supabase.from("pyp_question_mappings").insert(mappings);
          mappedCount++;
        }
      }
    }

    // ------------------------------------------------------
    // DONE
    // ------------------------------------------------------
    return NextResponse.json({
      success: true,
      pyp_paper_id: paper_id,
      teaching_paper_id: teachingPaperId,
      total_questions: questions.length,
      questions_with_tree_mappings: mappedCount,
    });
  } catch (err: any) {
    console.error("🔥 AI-MAP ERROR:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
