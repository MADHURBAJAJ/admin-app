import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { openai } from "@/lib/openai";

export const runtime = "nodejs";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const MONTH_MAP: Record<string, string> = {
  jan: "january", january: "january",
  feb: "february", february: "february",
  mar: "march", march: "march",
  apr: "april", april: "april",
  may: "may",
  jun: "june", june: "june",
  jul: "july", july: "july",
  aug: "august", august: "august",
  sep: "september", sept: "september", september: "september",
  oct: "october", october: "october",
  nov: "november", november: "november",
  dec: "december", december: "december",
};

function romanToArabic(token: string): string {
  const map: Record<string, string> = { i: "1", ii: "2", iii: "3", iv: "4", v: "5" };
  return map[token] || token;
}

function tokenizeAttempt(s: string): string[] {
  const base = String(s || "").toLowerCase()
    .replace(/[._,]/g, " ")
    .replace(/[\-\/]+/g, " ")
    .replace(/\battempt\b|\bsession\b|\bexam\b|\bmodule\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const rawTokens = base.split(" ").filter(Boolean);
  return rawTokens
    .map(t => MONTH_MAP[t] || t)
    .map(t => romanToArabic(t))
    .filter(Boolean);
}

function normalizeAttemptLabel(s: string): string {
  return tokenizeAttempt(s).join(" ");
}
function scoreAttemptMatch(target: string, candidate: string): number {
  const tks = new Set(tokenizeAttempt(target));
  const cks = new Set(tokenizeAttempt(candidate));
  if (tks.size === 0 || cks.size === 0) return 0;
  let intersect = 0;
  tks.forEach(t => { if (cks.has(t)) intersect++; });
  // weight: exact string after normalization wins
  const exact = normalizeAttemptLabel(target) === normalizeAttemptLabel(candidate) ? 2 : 0;
  // bonus if a 4-digit year overlaps
  const yearRe = /\b(19|20)\d{2}\b/;
  const ty = (target.match(yearRe) || [])[0];
  const cy = (candidate.match(yearRe) || [])[0];
  const yearBonus = ty && cy && ty === cy ? 1 : 0;
  // basic Jaccard-like overlap plus bonuses
  return exact + yearBonus + intersect / Math.max(tks.size, cks.size);
}

function canonicalizeQn(s: string): string {
  return String(s || "")
    .replace(/\s+/g, "")
    .replace(/\(\s*/g, "(")
    .replace(/\s*\)/g, ")");
}

function qnVariants(original: string): string[] {
  const base = canonicalizeQn(original);
  const variants = new Set<string>();
  variants.add(base);
  // remove hyphens
  variants.add(base.replace(/-/g, ""));
  // strip sub-sub roman i/ii/iii at end like ...(i)
  variants.add(base.replace(/\(i{1,3}\)$/i, ""));
  // also strip plain trailing i/ii/iii
  variants.add(base.replace(/i{1,3}$/i, ""));
  // strip part letter e.g., 2(b) => 2
  variants.add(base.replace(/\([a-z]\)$/i, "").replace(/\([A-Z]\)$/i, ""));
  // ensure plain number variant
  const numOnly = base.match(/^\d+/)?.[0];
  if (numOnly) variants.add(numOnly);
  // variant removing all parentheses
  variants.add(base.replace(/[()]/g, ""));
  return Array.from(variants);
}

function normalizeForCompare(s: string | null | undefined): string {
  return String(s || "")
    .toLowerCase()
    .replace(/question\s*/g, "q")
    .replace(/^q\s*/, "q")
    .replace(/[\s._,:-]+/g, "")
    .replace(/\(\s*/g, "(")
    .replace(/\s*\)/g, ")");
}

export async function POST(req: Request) {
  const requestId = Math.random().toString(36).slice(2, 10);
  try {
    const body = await req.json();
    const {
      subjectId,
      paperId,
      chapter_name,
      topic_name,
      concept_name,
      attempt,
      question_nos,
      count = 3,
      type = 'theory', // default type
      question_types, // optional array
      node_id: explicitNodeId,
    } = body || {};

    console.log('[generate-concept-practice][request]', {
      requestId,
      subjectId,
      paperId,
      chapter_name,
      topic_name,
      concept_name,
      attempt,
      question_nos,
      count,
      type,
      hasQuestionTypes: Array.isArray(question_types),
      hasExplicitNodeId: !!explicitNodeId,
    });

    if ((!subjectId && !paperId) || !concept_name || !attempt || !Array.isArray(question_nos) || question_nos.length === 0) {
      console.warn('[generate-concept-practice][request]', {
        requestId,
        message: 'Missing required fields',
        subjectIdPresent: !!subjectId,
        paperIdPresent: !!paperId,
        hasConceptName: !!concept_name,
        hasAttempt: !!attempt,
        questionCount: Array.isArray(question_nos) ? question_nos.length : 0,
      });
      return NextResponse.json({ success: false, error: "Missing required fields (need subjectId or paperId)" }, { status: 400 });
    }

  const targetAttempt = normalizeAttemptLabel(attempt);

  // --- Resolve node_id for the relevant node (chapter, topic, or concept) ---
  // If the client has explicitly provided a node_id (e.g. from node picker), trust it and skip name-based resolution.
  let node_id: string | null = explicitNodeId || null;
    // Prefer concept, then topic, then chapter
  if (!node_id && concept_name) {
      // Try to resolve concept node
      const { data: chapterNode, error: chapterErr } = await supabase
        .from("chapter_tree")
        .select("id")
        .eq("title", chapter_name)
        .eq("node_type", "chapter")
        .maybeSingle();
      if (chapterErr) {
        console.error('[generate-concept-practice][chapterLookupError]', { requestId, chapter_name, error: chapterErr });
      }
      if (chapterNode) {
        const { data: topicNode, error: topicErr } = await supabase
          .from("chapter_tree")
          .select("id")
          .eq("title", topic_name)
          .eq("node_type", "topic")
          .eq("parent_id", chapterNode.id)
          .maybeSingle();
        if (topicErr) {
          console.error('[generate-concept-practice][topicLookupError]', { requestId, topic_name, parentId: chapterNode.id, error: topicErr });
        }
        if (topicNode) {
          const { data: conceptNode, error: conceptErr } = await supabase
            .from("chapter_tree")
            .select("id")
            .eq("title", concept_name)
            .eq("node_type", "concept")
            .eq("parent_id", topicNode.id)
            .maybeSingle();
          if (conceptErr) {
            console.error('[generate-concept-practice][conceptLookupError]', { requestId, concept_name, parentId: topicNode.id, error: conceptErr });
          }
          if (conceptNode) node_id = conceptNode.id;
        }
      }
    }
  if (!node_id && topic_name) {
      // Try to resolve topic node
      const { data: chapterNode, error: chapterErr } = await supabase
        .from("chapter_tree")
        .select("id")
        .eq("title", chapter_name)
        .eq("node_type", "chapter")
        .maybeSingle();
      if (chapterErr) {
        console.error('[generate-concept-practice][chapterLookupError-topic]', { requestId, chapter_name, error: chapterErr });
      }
      if (chapterNode) {
        const { data: topicNode, error: topicErr } = await supabase
          .from("chapter_tree")
          .select("id")
          .eq("title", topic_name)
          .eq("node_type", "topic")
          .eq("parent_id", chapterNode.id)
          .maybeSingle();
        if (topicErr) {
          console.error('[generate-concept-practice][topicLookupError-topic]', { requestId, topic_name, parentId: chapterNode.id, error: topicErr });
        }
        if (topicNode) node_id = topicNode.id;
      }
    }
  if (!node_id && chapter_name) {
      // Try to resolve chapter node
      const { data: chapterNode, error: chapterErr } = await supabase
        .from("chapter_tree")
        .select("id")
        .eq("title", chapter_name)
        .eq("node_type", "chapter")
        .maybeSingle();
      if (chapterErr) {
        console.error('[generate-concept-practice][chapterLookupError-chapter]', { requestId, chapter_name, error: chapterErr });
      }
      if (chapterNode) node_id = chapterNode.id;
    }
    if (!node_id) {
      // Fuzzy search for possible matches by name/type
      let possibleNodes: any[] = [];
      if (concept_name) {
        const { data: conceptNodes, error: conceptErr } = await supabase
          .from("chapter_tree")
          .select("id, title, node_type, parent_id")
          .ilike("title", `%${concept_name}%`)
          .eq("node_type", "concept");
        if (conceptErr) {
          console.error('[generate-concept-practice][fuzzyConceptError]', { requestId, concept_name, error: conceptErr });
        }
        possibleNodes = conceptNodes || [];
      } else if (topic_name) {
        const { data: topicNodes, error: topicErr } = await supabase
          .from("chapter_tree")
          .select("id, title, node_type, parent_id")
          .ilike("title", `%${topic_name}%`)
          .eq("node_type", "topic");
        if (topicErr) {
          console.error('[generate-concept-practice][fuzzyTopicError]', { requestId, topic_name, error: topicErr });
        }
        possibleNodes = topicNodes || [];
      } else if (chapter_name) {
        const { data: chapterNodes, error: chapterErr } = await supabase
          .from("chapter_tree")
          .select("id, title, node_type, parent_id")
          .ilike("title", `%${chapter_name}%`)
          .eq("node_type", "chapter");
        if (chapterErr) {
          console.error('[generate-concept-practice][fuzzyChapterError]', { requestId, chapter_name, error: chapterErr });
        }
        possibleNodes = chapterNodes || [];
      }
      console.warn('[generate-concept-practice][nodeResolutionFailed]', {
        requestId,
        chapter_name,
        topic_name,
        concept_name,
        possibleNodeCount: possibleNodes.length,
      });

      // If there is exactly one possible node, auto-pick it to avoid bothering the user.
      if (possibleNodes.length === 1) {
        const only = possibleNodes[0];
        console.log('[generate-concept-practice][nodeResolutionAutoPick]', {
          requestId,
          pickedNodeId: only.id,
          pickedTitle: only.title,
          pickedType: only.node_type,
        });
        node_id = only.id;
      } else {
        // Otherwise, ask the client to let the user choose.
        return NextResponse.json({
            success: false,
            error: "NODE_RESOLUTION_FAILED",
            possibleNodes
          }, { status: 400 });
      }
    }

    // 1) Resolve PYP paper
    let paperIdToUse: string | null = null;
    if (paperId) {
      // Use curriculum paper scope: resolve PYP by paper_id + attempt
      const { data: papersByCurr, error: pErr } = await supabase
        .from("pyp_papers")
        .select("id, paper_id, subject_id, attempt_label")
        .eq("paper_id", paperId);
      if (pErr) {
        return NextResponse.json({ success: false, error: pErr.message }, { status: 500 });
      }
      const list = (papersByCurr || []) as Array<{ id: string; attempt_label: string }>; 
      // 1) Try exact after normalization
      const exact = list.filter(p => normalizeAttemptLabel(p.attempt_label) === targetAttempt);
      if (exact.length > 0) {
        paperIdToUse = exact[0].id;
      } else {
        // 2) Fuzzy fallback: pick best score
        let best = { id: null as null | string, score: -1 };
        for (const p of list) {
          const s = scoreAttemptMatch(targetAttempt, p.attempt_label);
          if (s > best.score) { best = { id: p.id, score: s }; }
        }
        if (best.id && best.score >= 1) { // require at least some overlap (year or tokens)
          paperIdToUse = best.id;
        } else {
          return NextResponse.json({ success: false, error: "No matching PYP found for this attempt under the selected paper." }, { status: 404 });
        }
      }
    } else if (subjectId) {
      // Fallback: resolve by subject + attempt label
      const { data: papers, error: pErr } = await supabase
        .from("pyp_papers")
        .select("id, subject_id, attempt_label")
        .eq("subject_id", subjectId);
      if (pErr) {
        return NextResponse.json({ success: false, error: pErr.message }, { status: 500 });
      }
      const list = (papers || []) as Array<{ id: string; attempt_label: string }>;
      const exact = list.filter(p => normalizeAttemptLabel(p.attempt_label) === targetAttempt);
      if (exact.length > 0) {
        paperIdToUse = exact[0].id;
      } else {
        let best = { id: null as null | string, score: -1 };
        for (const p of list) {
          const s = scoreAttemptMatch(targetAttempt, p.attempt_label);
          if (s > best.score) { best = { id: p.id, score: s }; }
        }
        if (best.id && best.score >= 1) {
          paperIdToUse = best.id;
        } else {
          return NextResponse.json({ success: false, error: "No matching PYP found for this attempt under the selected subject." }, { status: 404 });
        }
      }
    }

    // 2) Map analytics question_nos to pyp_questions via variants
    const exemplarTexts: string[] = [];
    const seenQids = new Set<string>();

    for (const qn of question_nos) {
      const variants = qnVariants(qn);
      let found = null as any;
      for (const v of variants) {
        const { data: pq, error: qErr } = await supabase
          .from("pyp_questions")
          .select("id, question_number, question_text, marks, question_order")
          .eq("pyp_paper_id", paperIdToUse as any)
          .eq("question_number", v)
          .limit(5);
        if (qErr) continue;
        if (pq && pq.length > 0) { found = pq[0]; break; }
      }
      if (found && found.question_text && !seenQids.has(found.id)) {
        exemplarTexts.push(found.question_text);
        seenQids.add(found.id);
      }
      if (exemplarTexts.length >= 4) break; // keep context light
    }

    if (exemplarTexts.length === 0) {
      // Fallback: fetch all questions for this paper once and try local fuzzy/normalized matching
      const { data: allQs, error: allErr } = await supabase
        .from("pyp_questions")
        .select("id, question_number, question_text, marks, question_order")
        .eq("pyp_paper_id", paperIdToUse as any)
        .order("question_order", { ascending: true });

      if (!allErr && Array.isArray(allQs)) {
        const seen = new Set<string>();
        for (const qn of question_nos) {
          const vars = qnVariants(qn);
          const canonSet = new Set(vars.map(v => normalizeForCompare(v)));
          // 1) exact normalized equality on question_number
          let match = (allQs as any[]).find((row) => canonSet.has(normalizeForCompare(row.question_number)) && row.question_text);
          // 2) if not found, try leading-number heuristic
          if (!match) {
            const lead = String(qn).match(/^(\d+)/)?.[1];
            if (lead) {
              match = (allQs as any[]).find((row) => {
                const dbn = String(row.question_number || "").toLowerCase();
                return (dbn.startsWith(lead) || dbn.startsWith(`q${lead}`)) && row.question_text;
              });
            }
          }
          if (match && match.question_text && !seen.has(match.id)) {
            exemplarTexts.push(match.question_text);
            seen.add(match.id);
          }
          if (exemplarTexts.length >= 4) break;
        }
      }

      if (exemplarTexts.length === 0) {
        return NextResponse.json({ success: false, error: "Could not resolve full questions for the given attempt/questions." }, { status: 404 });
      }
    }

    // 3) Compose AI prompt
    const system = `You are an expert exam setter. Output only plain text without markdown or code fences.`;
    const outline = `Chapter: ${chapter_name || "-"}\nTopic: ${topic_name || "-"}\nConcept: ${concept_name}`;
    const exemplars = exemplarTexts.map((t, i) => `${i + 1}) ${t}`).join("\n\n");
    const user = [
      `Subject ID: ${subjectId}`,
      `Attempt: ${attempt}`,
      outline,
      `Exemplar questions from this actual paper (for style/context):`,
      exemplars,
      `\nTask: Generate ${count} new exam-style questions that simulate realistic exam context but specifically practice the concept: ${concept_name}. Do not reveal answers. Plain text only, number them 1..${count}. Avoid copying exemplar content; create fresh but stylistically similar items.`,
    ].join("\n\n");

    const resp = await openai.responses.create({
      model: "gpt-4.1",
      input: [
        { role: "system", content: system },
        { role: "user", content: user },
      ] as any,
      temperature: 0.7,
    });

    const text = resp.output_text || "";
    // Split by 1), 2) ... patterns but keep robust fallback
    const parts = text
      .split(/\n\s*\d+\)\s*/)
      .map((p: string) => p.trim())
      .filter(Boolean);

    const questions = parts.length >= 2 ? parts : [text.trim()].filter(Boolean);

    // --- Store generated questions in pyp_generated_questions ---
    // Draft-only: return generated questions and context, do not save yet.
    return NextResponse.json({
      success: true,
      questions,
      exemplars_used: exemplarTexts.length,
      paper_id: paperIdToUse,
      node_id,
      type,
      attempt,
      subject_id: subjectId,
    });
  } catch (err: any) {
    console.error("generate-concept-practice error:", err);
    return NextResponse.json({ success: false, error: err?.message || "Server error" }, { status: 500 });
  }
}
