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

type ChapterTreeRow = {
  id: string;
  chapter_id: string;
  parent_id: string | null;
  node_type: "topic" | "subtopic" | "concept";
  title: string;
};

type AnalyticsHierarchyRow = {
  topic_no: number | null;
  topic_name: string | null;
  subtopic_name: string | null;
  concept_name: string | null;
  chapter_name: string | null;
};

function normalizeHierarchyName(value: unknown): string {
  return String(value ?? "")
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function analyticsMappingScope(paperId: string | null, subjectId: string | null) {
  if (paperId) return { scopeType: "paper", scopeId: paperId } as const;
  if (subjectId) return { scopeType: "subject", scopeId: subjectId } as const;
  return null;
}

async function findMappedChapterId(
  analyticsChapterName: string,
  paperId: string | null,
  subjectId: string | null
): Promise<string | null> {
  const scope = analyticsMappingScope(paperId, subjectId);
  if (!scope) return null;
  const result = await supabase
    .from("analytics_chapter_mappings")
    .select("chapter_id")
    .eq("analytics_chapter_key", normalizeHierarchyName(analyticsChapterName))
    .eq("scope_type", scope.scopeType)
    .eq("scope_id", scope.scopeId)
    .maybeSingle();
  if (result.error) {
    throw new Error(`Could not read analytics chapter mapping: ${result.error.message}`);
  }
  return result.data?.chapter_id ?? null;
}

async function saveChapterMapping(
  analyticsChapterName: string,
  chapterId: string,
  paperId: string | null,
  subjectId: string | null
): Promise<void> {
  const scope = analyticsMappingScope(paperId, subjectId);
  if (!scope) return;
  const result = await supabase.from("analytics_chapter_mappings").upsert({
    analytics_chapter_key: normalizeHierarchyName(analyticsChapterName),
    analytics_chapter_name: analyticsChapterName,
    scope_type: scope.scopeType,
    scope_id: scope.scopeId,
    chapter_id: chapterId,
    updated_at: new Date().toISOString(),
  }, { onConflict: "analytics_chapter_key,scope_type,scope_id" });
  if (result.error) {
    throw new Error(`Could not save analytics chapter mapping: ${result.error.message}`);
  }
}

function findUniqueNameMatch<T>(rows: T[], name: string, getName: (row: T) => unknown): T | null {
  const target = normalizeHierarchyName(name);
  if (!target) return null;
  const exact = rows.filter((row) => normalizeHierarchyName(getName(row)) === target);
  if (exact.length === 1) return exact[0];
  const partial = rows.filter((row) => {
    const candidate = normalizeHierarchyName(getName(row));
    return candidate.includes(target) || target.includes(candidate);
  });
  return partial.length === 1 ? partial[0] : null;
}

async function createChapterTreeFromAnalytics(
  chapterId: string,
  chapterName: string,
  paperId: string | null,
  subjectId: string | null,
  providedRows: AnalyticsHierarchyRow[] = []
): Promise<ChapterTreeRow[]> {
  let analyticsRows: AnalyticsHierarchyRow[] | null = providedRows;

  if (!analyticsRows.length) {
    let analyticsQuery = supabase
      .from("analytics_questions")
      .select("topic_no, topic_name, subtopic_name, concept_name, chapter_name")
      .eq("chapter_name", chapterName);
    if (paperId) analyticsQuery = analyticsQuery.eq("paper_id", paperId);
    else if (subjectId) analyticsQuery = analyticsQuery.eq("subject_id", subjectId);

    const analyticsResult = await analyticsQuery;
    analyticsRows = analyticsResult.data as AnalyticsHierarchyRow[] | null;
    if (analyticsResult.error) {
      throw new Error(`Could not read analytics hierarchy: ${analyticsResult.error.message}`);
    }
  }

  // The analytics chapter title can differ only in punctuation or wording from
  // the curriculum title. Fall back to the scoped rows and match it locally.
  if (!analyticsRows?.length) {
    let scopedQuery = supabase
      .from("analytics_questions")
      .select("topic_no, topic_name, subtopic_name, concept_name, chapter_name");
    if (paperId) scopedQuery = scopedQuery.eq("paper_id", paperId);
    else if (subjectId) scopedQuery = scopedQuery.eq("subject_id", subjectId);
    const scoped = await scopedQuery;
    if (scoped.error) throw new Error(`Could not read analytics hierarchy: ${scoped.error.message}`);
    const chapterNames = Array.from(
      new Set(((scoped.data ?? []) as AnalyticsHierarchyRow[]).map((row) => String(row.chapter_name ?? "").trim()).filter(Boolean))
    );
    const matchedName = findUniqueNameMatch(chapterNames, chapterName, (name) => name);
    analyticsRows = matchedName
      ? ((scoped.data ?? []) as AnalyticsHierarchyRow[]).filter((row) => row.chapter_name === matchedName)
      : [];
  }

  if (!analyticsRows?.length) {
    throw new Error("No analytics topics or concepts were found for this chapter.");
  }

  const nodes: Array<ChapterTreeRow & {
    summary: string;
    short_explanation: string;
    explanation: string;
    node_path: string;
    order_index: number;
  }> = [];
  const topicIds = new Map<string, { id: string; path: string; nextChild: number }>();
  const subtopicIds = new Map<string, { id: string; path: string; nextChild: number }>();
  const conceptKeys = new Set<string>();

  const sortedRows = [...analyticsRows].sort(
    (a, b) => Number(a.topic_no ?? 0) - Number(b.topic_no ?? 0)
  );
  for (const row of sortedRows) {
    const topicTitle = String(row.topic_name ?? "").trim();
    const conceptTitle = String(row.concept_name ?? "").trim();
    if (!topicTitle || !conceptTitle) continue;

    const topicKey = normalizeHierarchyName(topicTitle);
    let topic = topicIds.get(topicKey);
    if (!topic) {
      const order = topicIds.size + 1;
      topic = { id: crypto.randomUUID(), path: String(order), nextChild: 1 };
      topicIds.set(topicKey, topic);
      nodes.push({
        id: topic.id, chapter_id: chapterId, parent_id: null, node_type: "topic",
        title: topicTitle, summary: "", short_explanation: "", explanation: "",
        node_path: topic.path, order_index: order,
      });
    }

    const subtopicTitle = String(row.subtopic_name ?? "").trim();
    let parent = topic;
    if (subtopicTitle) {
      const subtopicKey = `${topicKey}::${normalizeHierarchyName(subtopicTitle)}`;
      let subtopic = subtopicIds.get(subtopicKey);
      if (!subtopic) {
        const order = topic.nextChild++;
        subtopic = { id: crypto.randomUUID(), path: `${topic.path}.${order}`, nextChild: 1 };
        subtopicIds.set(subtopicKey, subtopic);
        nodes.push({
          id: subtopic.id, chapter_id: chapterId, parent_id: topic.id, node_type: "subtopic",
          title: subtopicTitle, summary: "", short_explanation: "", explanation: "",
          node_path: subtopic.path, order_index: order,
        });
      }
      parent = subtopic;
    }

    const conceptKey = `${parent.id}::${normalizeHierarchyName(conceptTitle)}`;
    if (conceptKeys.has(conceptKey)) continue;
    conceptKeys.add(conceptKey);
    const order = parent.nextChild++;
    nodes.push({
      id: crypto.randomUUID(), chapter_id: chapterId, parent_id: parent.id, node_type: "concept",
      title: conceptTitle, summary: "", short_explanation: "", explanation: "",
      node_path: `${parent.path}.${order}`, order_index: order,
    });
  }

  if (!nodes.some((node) => node.node_type === "concept")) {
    throw new Error("Analytics did not contain any usable topic/concept hierarchy.");
  }

  // Recheck immediately before insertion so concurrent generation requests do
  // not both create the same tree.
  const existing = await supabase
    .from("chapter_tree")
    .select("id, chapter_id, parent_id, node_type, title")
    .eq("chapter_id", chapterId);
  if (existing.error) throw new Error(`Could not check chapter tree: ${existing.error.message}`);
  if (existing.data?.length) return existing.data as ChapterTreeRow[];

  const inserted = await supabase
    .from("chapter_tree")
    .insert(nodes)
    .select("id, chapter_id, parent_id, node_type, title");
  if (inserted.error) throw new Error(`Could not create chapter tree: ${inserted.error.message}`);
  return (inserted.data ?? []) as ChapterTreeRow[];
}

function flattenProvidedAnalyticsChapter(chapter: unknown): AnalyticsHierarchyRow[] {
  if (!chapter || typeof chapter !== "object") return [];
  const value = chapter as {
    chapter_name?: unknown;
    topics?: Array<{
      topic_no?: unknown;
      topic_name?: unknown;
      subtopics?: Array<{ subtopic_name?: unknown; concepts?: Array<{ concept_name?: unknown }> }>;
      concepts?: Array<{ concept_name?: unknown }>;
    }>;
  };
  const rows: AnalyticsHierarchyRow[] = [];
  const chapterName = String(value.chapter_name ?? "").trim() || null;
  for (const [topicIndex, topic] of (value.topics ?? []).entries()) {
    const topicName = String(topic.topic_name ?? "").trim() || null;
    for (const concept of topic.concepts ?? []) {
      rows.push({
        chapter_name: chapterName,
        topic_no: Number(topic.topic_no ?? topicIndex),
        topic_name: topicName,
        subtopic_name: null,
        concept_name: String(concept.concept_name ?? "").trim() || null,
      });
    }
    for (const subtopic of topic.subtopics ?? []) {
      for (const concept of subtopic.concepts ?? []) {
        rows.push({
          chapter_name: chapterName,
          topic_no: Number(topic.topic_no ?? topicIndex),
          topic_name: topicName,
          subtopic_name: String(subtopic.subtopic_name ?? "").trim() || null,
          concept_name: String(concept.concept_name ?? "").trim() || null,
        });
      }
    }
  }
  return rows;
}

function resolveTreeNode(
  rows: ChapterTreeRow[],
  topicName: string | null,
  conceptName: string | null
): ChapterTreeRow | null {
  const topics = rows.filter((row) => row.node_type === "topic" && !row.parent_id);
  const topic = topicName ? findUniqueNameMatch(topics, topicName, (row) => row.title) : null;
  if (!topic) return null;
  if (!conceptName) return topic;

  const childrenByParent = new Map<string, ChapterTreeRow[]>();
  for (const row of rows) {
    if (!row.parent_id) continue;
    const children = childrenByParent.get(row.parent_id) ?? [];
    children.push(row);
    childrenByParent.set(row.parent_id, children);
  }
  const descendants: ChapterTreeRow[] = [];
  const queue = [...(childrenByParent.get(topic.id) ?? [])];
  while (queue.length) {
    const node = queue.shift()!;
    descendants.push(node);
    queue.push(...(childrenByParent.get(node.id) ?? []));
  }
  return findUniqueNameMatch(
    descendants.filter((row) => row.node_type === "concept"),
    conceptName,
    (row) => row.title
  );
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
      chapter_id: explicitChapterId,
      analytics_chapter: analyticsChapter,
      exemplar_questions: providedExemplarQuestions,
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

  // Resolve against the real schema: chapters live in `chapters`, while
  // `chapter_tree` contains topic/subtopic/concept rows linked by chapter_id.
  let node_id: string | null = explicitNodeId || null;
  let treeCreatedFromAnalytics = false;
  let mappedChapterId: string | null = null;
  let resolvedChapterId: string | null = explicitChapterId || null;
  if (!node_id) {
    // Analytics chapter names are not curriculum chapter names. The target
    // chapter must therefore come from the user's database-chapter selection.
    mappedChapterId = explicitChapterId
      ? null
      : await findMappedChapterId(chapter_name, paperId || null, subjectId || null);
    const chapterId = explicitChapterId || mappedChapterId;
    if (!chapterId) {
      return NextResponse.json({
        success: false,
        error: "CHAPTER_SELECTION_REQUIRED",
        message: "Select the matching database chapter before generating its tree.",
      }, { status: 400 });
    }
    resolvedChapterId = chapterId;

    let chapterCheck = supabase.from("chapters").select("id").eq("id", chapterId);
    if (paperId) chapterCheck = chapterCheck.eq("paper_id", paperId);
    else if (subjectId) chapterCheck = chapterCheck.eq("subject_id", subjectId);
    const checkedChapter = await chapterCheck.maybeSingle();
    if (checkedChapter.error || !checkedChapter.data) {
      return NextResponse.json({
        success: false,
        error: "INVALID_CHAPTER_SELECTION",
        message: "The selected chapter does not belong to the current paper or subject.",
      }, { status: 400 });
    }

    const treeResult = await supabase
      .from("chapter_tree")
      .select("id, chapter_id, parent_id, node_type, title")
      .eq("chapter_id", chapterId);
    if (treeResult.error) {
      throw new Error(`Could not load chapter tree: ${treeResult.error.message}`);
    }

    let treeRows = (treeResult.data ?? []) as ChapterTreeRow[];
    if (treeRows.length === 0) {
      treeRows = await createChapterTreeFromAnalytics(
        chapterId,
        chapter_name,
        paperId || null,
        subjectId || null,
        flattenProvidedAnalyticsChapter(analyticsChapter)
      );
      treeCreatedFromAnalytics = true;
      console.log('[generate-concept-practice][analyticsTreeCreated]', {
        requestId,
        chapterId,
        nodeCount: treeRows.length,
      });
    }

    const resolvedNode = resolveTreeNode(treeRows, topic_name || null, concept_name || null);
    node_id = resolvedNode?.id ?? null;
    if (!node_id) {
      const possibleNodes = treeRows
        .filter((row) => row.node_type === (concept_name ? "concept" : "topic"))
        .map(({ id, title, node_type, parent_id }) => ({ id, title, node_type, parent_id }));
      return NextResponse.json({
        success: false,
        error: "NODE_RESOLUTION_FAILED",
        message: "The chapter tree exists, but the analytics topic/concept did not have a unique match.",
        possibleNodes,
      }, { status: 400 });
    }

  }

  if (explicitChapterId) {
    await saveChapterMapping(
      chapter_name,
      explicitChapterId,
      paperId || null,
      subjectId || null
    );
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
    const exemplarTexts: string[] = Array.isArray(providedExemplarQuestions)
      ? providedExemplarQuestions
          .map((value: unknown) => String(value ?? "").trim())
          .filter(Boolean)
          .slice(0, 4)
      : [];
    const seenQids = new Set<string>();

    if (exemplarTexts.length === 0) {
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
      chapter_id: resolvedChapterId,
      tree_created_from_analytics: treeCreatedFromAnalytics,
      type,
      attempt,
      subject_id: subjectId,
    });
  } catch (err: any) {
    console.error("generate-concept-practice error:", err);
    return NextResponse.json({ success: false, error: err?.message || "Server error" }, { status: 500 });
  }
}
