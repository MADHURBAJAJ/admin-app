"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronRight, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { storeGeneratedQuestionsApi } from "@/lib/storeGeneratedQuestions";
import ChatPracticePanel, { ChatPracticePanelProps } from "./ChatPracticePanel";
import AttemptViewer from "./AnalyticsTable/AttemptViewer";
import PracticeDrawer from "./AnalyticsTable/PracticeDrawer";
import GeneratedViewer from "./AnalyticsTable/GeneratedViewer";
import QuestionModal from "./AnalyticsTable/QuestionModal";
import { GeneratorModal } from "./AnalyticsTable/GeneratorModal";
import ChapterTreePanel from "./AnalyticsTable/ChapterTreePanel";

/* ================================
   TYPES (SHARED)
================================ */

import type { AnalyticsJson } from "./examAnalyticsTypes";
import {
  buildChapterTreeFromRows,
  groupChaptersByName,
  getChapterYearSummary,
  getTopicYearSummary,
  normalizeAttemptKey,
  normalizeChapterName,
} from "./AnalyticsTable/helpers";
import ChapterTreeSelector from "./AnalyticsTable/ChapterTreeSelector";

/* ================================
   ANALYTICS TABLE (EXTRACTED)
================================ */

export default function AnalyticsTable({
  analyticsData,
  chapterTree,
  subjectId,
  paperId,
}: {
  analyticsData: AnalyticsJson[];
  chapterTree: any[];
  subjectId: string | null;
  paperId: string | null;
}) {
  const router = useRouter();
  
  console.log('[AnalyticsTable] analyticsData prop:', analyticsData);
  const [openQuestion, setOpenQuestion] = useState<null | { question: any; concept: any; topic: any; chapter: any }>(null);

  async function openAnalyticsQuestion(payload: { question: any; concept: any; topic: any; chapter: any }) {
    const existingText = String(
      payload.question?.question_text ||
      payload.question?.full_question_text ||
      payload.question?.prompt ||
      ""
    ).trim();
    if (existingText) {
      setOpenQuestion(payload);
      return;
    }

    setOpenQuestion({
      ...payload,
      question: { ...payload.question, question_text: "Loading full question…" },
    });

    try {
      const response = await fetch('/api/analytics/generate-concept-practice/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: paperId || null,
          subjectId: subjectId || null,
          attempt: payload.question?.attempt,
        }),
      });
      const result = await response.json();
      const normalizeQuestionNumber = (value: unknown) =>
        String(value ?? "")
          .toLocaleLowerCase()
          .replace(/^question\s*/, "")
          .replace(/^q\s*/, "")
          .replace(/[\s._:-]+/g, "")
          .replace(/[()]/g, "");
      const target = normalizeQuestionNumber(payload.question?.question_no);
      const match = Array.isArray(result?.questions)
        ? result.questions.find(
            (question: any) => normalizeQuestionNumber(question.question_number) === target
          )
        : null;
      setOpenQuestion({
        ...payload,
        question: {
          ...payload.question,
          question_text: match?.question_text ||
            (response.ok
              ? "Full question text was not found for this question number and attempt."
              : result?.error || "Could not load the full question text."),
          marks: match?.marks ?? payload.question?.marks,
        },
      });
    } catch (error) {
      setOpenQuestion({
        ...payload,
        question: {
          ...payload.question,
          question_text: error instanceof Error ? error.message : "Could not load the full question text.",
        },
      });
    }
  }
  const [expandedChapter, setExpandedChapter] = useState<{ [key: number]: boolean }>({});
  // expandedTopic is now per-chapter: { [chapterIdx]: { [topicNo]: boolean } }
  // Track expanded topics per chapter using string keys derived from topic_no/topic_name
  const [expandedTopic, setExpandedTopic] = useState<{ [chapterIdx: number]: { [topicKey: string]: boolean } }>({});
  const [openAttempt, setOpenAttempt] = useState<null | { attempt: string; scope: 'chapter' | 'topic'; chapter: AnalyticsJson; topic?: AnalyticsJson['topics'][number]; items: Array<{ question: any; concept: any; topic: any; chapter: any }>; totalMarks: number }>(null);
  const [subjectName, setSubjectName] = useState<string | null>(null);
  const [openPractice, setOpenPractice] = useState<null | { scope: 'chapter' | 'topic' | 'concept'; title: string; filters: any; questions: any[]; loading: boolean }>(null);
  const [openChatPractice, setOpenChatPractice] = useState<
    | null
    | {
        scope: "chapter" | "topic" | "concept";
        title: string;
        nodeId: string | null;
        conceptNodeIds?: string[];
    }
  >(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const [openGenerator, setOpenGenerator] = useState<null | {
    title: string;
    chapter: AnalyticsJson | any;
    topic: AnalyticsJson['topics'][number] | any;
    concept: { concept_name: string; questions: any[] } | any;
    attempts: string[];
    selectedAttempt: string | null;
    count: number;
    loading: boolean;
    generated: string[];
    error?: string | null;
    inspectLoading?: boolean;
    resolvedAttemptLabel?: string | null;
    availableQuestions?: Array<{ id: string; question_number: string | null; marks?: number | null }>;
    selectedNumbers?: string[];
    // Refine chat state
    refineOpen?: boolean;
    refineLoading?: boolean;
    refineInput?: string;
    chat?: Array<{ role: 'user' | 'assistant'; content: string }>;
    // Node picker state
    possibleNodes?: Array<{ id: string; title: string; node_type: string; parent_id?: string | null }>;
    showNodePicker?: boolean;
    selectedNodeId?: string;
    // Chapter tree modal state
    showChapterTreeModal?: boolean;
    requestedPaperId?: string | null;
    requestedSubjectId?: string | null;
    requestedChapterName?: string | null;
    selectedChapterId?: string;
    chapterTreeLoadError?: string | null;
    // Store-to-DB selection state
    storeSelection?: boolean[];
    storeLoading?: boolean;
    storeError?: string | null;
    storeSuccess?: string | null;
  }>(null);

  // helper functions imported from ./AnalyticsTable/helpers

  function openAttemptViewerForChapter(chapter: AnalyticsJson, attempt: string) {
    const key = normalizeAttemptKey(attempt);
    const items: Array<{ question: any; concept: any; topic: any; chapter: any }> = [];
    let totalMarks = 0;
  (Array.isArray(chapter.topics) ? chapter.topics : []).forEach((topic: any) => {
      const collect = (concepts: any[]) => {
        (Array.isArray(concepts) ? concepts : []).forEach((concept: any) => {
          const qs: any[] = Array.isArray(concept.questions) ? concept.questions : [];
          qs.forEach((q: any) => {
            if (normalizeAttemptKey(q.attempt) === key) {
              items.push({ question: q, concept, topic, chapter });
              const m = typeof q.marks === 'number' && !isNaN(q.marks) ? q.marks : 0;
              totalMarks += m;
            }
          });
        });
      };
      if (Array.isArray(topic.subtopics) && topic.subtopics.length > 0) {
        topic.subtopics.forEach((sub: any) => collect(sub?.concepts || []));
      }
      collect(topic?.concepts || []);
    });
    setOpenAttempt({ attempt, scope: 'chapter', chapter, items, totalMarks });
  }

  function openAttemptViewerForTopic(chapter: AnalyticsJson, topic: AnalyticsJson['topics'][number], attempt: string) {
    const key = normalizeAttemptKey(attempt);
    const items: Array<{ question: any; concept: any; topic: any; chapter: any }> = [];
    let totalMarks = 0;
    const collect = (concepts: any[]) => {
      (Array.isArray(concepts) ? concepts : []).forEach((concept: any) => {
        const qs: any[] = Array.isArray(concept.questions) ? concept.questions : [];
        qs.forEach((q: any) => {
          if (normalizeAttemptKey(q.attempt) === key) {
            items.push({ question: q, concept, topic, chapter });
            const m = typeof q.marks === 'number' && !isNaN(q.marks) ? q.marks : 0;
            totalMarks += m;
          }
        });
      });
    };
    if (Array.isArray(topic.subtopics) && topic.subtopics.length > 0) {
      topic.subtopics.forEach((sub: any) => collect(sub?.concepts || []));
    }
    collect(topic?.concepts || []);
    setOpenAttempt({ attempt, scope: 'topic', chapter, topic, items, totalMarks });
  }

  // Ensure at least one chapter is expanded after reload if there is data
  React.useEffect(() => {
    if (analyticsData.length > 0 && Object.keys(expandedChapter).length === 0) {
      setExpandedChapter({ 0: true });
      setExpandedTopic({ 0: {} });
    }
  }, [analyticsData]);

  // Resolve subject name from chapterTree
  useEffect(() => {
    async function resolveSubject() {
      try {
        const subjectId = chapterTree?.[0]?.subject_id || null;
        if (!subjectId) { setSubjectName(null); return; }
  const { data, error } = await supabase.from('subjects').select('name').eq('id', subjectId).maybeSingle();
  const row = data as { name?: string } | null;
  if (!error && row?.name) setSubjectName(row.name);
        else setSubjectName(null);
      } catch {
        setSubjectName(null);
      }
    }
    resolveSubject();
  }, [chapterTree]);

  // Practice helpers
  async function openPracticeDrawer(scope: 'chapter' | 'topic' | 'concept', title: string, filters: any) {
    console.log('[AnalyticsTable][openPracticeDrawer] scope:', scope, {
      subjectId,
      paperId,
      nodeId: filters?.nodeId,
      filters,
    });
    setOpenPractice({ scope, title, filters, questions: [], loading: true });
    try {
      const res = await fetch('/api/analytics/practice-set', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectId: subjectId || null,
          paperId: paperId || null,
          chapterName: filters.chapterName || filters.chapters?.[0] || null,
          topicName: filters.topicName || filters.topics?.[0] || null,
          conceptName: filters.conceptName || null,
          limit: filters.limit || 10,
        })
      });
      const json = await res.json();
      setOpenPractice(prev => prev ? { ...prev, questions: json.questions || [], loading: false } : null);
    } catch (e) {
      setOpenPractice(prev => prev ? { ...prev, questions: [], loading: false } : null);
    }
  }

  function practiceChapter(chapter: AnalyticsJson) {
    openPracticeDrawer('chapter', `Practice  ${chapter.chapter_name}`, {
      chapterName: chapter.chapter_name,
    });
  }
  function practiceTopic(chapter: AnalyticsJson, topic: AnalyticsJson['topics'][number]) {
    openPracticeDrawer('topic', `Practice  ${chapter.chapter_name} / ${topic.topic_name}`, {
      chapterName: chapter.chapter_name,
      topicName: topic.topic_name,
    });
  }
  function practiceConcept(chapter: AnalyticsJson, topic: AnalyticsJson['topics'][number], concept: { concept_name: string }) {
    openPracticeDrawer('concept', `Practice  ${chapter.chapter_name} / ${topic.topic_name} / ${concept.concept_name}`, {
      chapterName: chapter.chapter_name,
      topicName: topic.topic_name,
      conceptName: concept.concept_name,
    });
  }

  // Chat practice helpers (PYP-led chat over /api/analytics/practice-chat)
  function openChatPracticePanel(
    scope: "chapter" | "topic" | "concept",
    title: string,
    nodeId: string | null,
    conceptNodeIds?: string[]
  ) {
    const uniqueConceptIds = Array.from(
      new Set((conceptNodeIds || []).filter((id) => !!id))
    );
    console.log("[AnalyticsTable][openChatPracticePanel]", {
      scope,
      title,
      nodeId,
      paperId,
      conceptNodeIds: uniqueConceptIds,
    });
    setOpenChatPractice({ scope, title, nodeId, conceptNodeIds: uniqueConceptIds });
  }

  function practiceChapterChat(chapter: AnalyticsJson) {
    const nodeId = (chapter as any).node_id ?? null;
    const title = `Chat practice ��� ${chapter.chapter_name}`;
    openChatPracticePanel('chapter', title, nodeId);
  }

  function practiceTopicChat(chapter: AnalyticsJson, topic: AnalyticsJson['topics'][number]) {
    const nodeId = (topic as any).node_id || (chapter as any).node_id || null;

    // Collect all child concept node_ids under this topic for "Next concept" navigation
    const conceptNodeIds = new Set<string>();
    const subtopics: any[] = Array.isArray((topic as any).subtopics)
      ? (topic as any).subtopics
      : [];
    subtopics.forEach((sub) => {
      const concepts: any[] = Array.isArray(sub?.concepts) ? sub.concepts : [];
      concepts.forEach((c) => {
        if (c?.node_id) conceptNodeIds.add(String(c.node_id));
      });
    });
    const directConcepts: any[] = Array.isArray((topic as any).concepts)
      ? (topic as any).concepts
      : [];
    directConcepts.forEach((c) => {
      if (c?.node_id) conceptNodeIds.add(String(c.node_id));
    });

    const title = `Chat practice ��� ${chapter.chapter_name} / ${topic.topic_name}`;
    openChatPracticePanel('topic', title, nodeId, Array.from(conceptNodeIds));
  }

  function practiceConceptChat(
    chapter: AnalyticsJson,
    topic: AnalyticsJson['topics'][number],
    concept: { concept_name: string }
  ) {
    const nodeId = (concept as any).node_id || (topic as any).node_id || (chapter as any).node_id || null;
    const title = `Chat practice ��� ${chapter.chapter_name} / ${topic.topic_name} / ${concept.concept_name}`;
    const conceptNodeIds = (concept as any).node_id
      ? [String((concept as any).node_id)]
      : [];
    openChatPracticePanel('concept', title, nodeId, conceptNodeIds);
  }

  // Concept-level Generate Practice
  function uniqueAttemptsForConcept(concept: any): string[] {
    const s = new Set<string>();
    (Array.isArray(concept?.questions) ? concept.questions : []).forEach((q: any) => {
      if (q?.attempt) s.add(String(q.attempt));
    });
    return Array.from(s).filter(Boolean).sort((a, b) => b.localeCompare(a));
  }

  function openGenerateModal(chapter: any, topic: any, concept: any) {
    // A previously opened chapter tree must never be reused for a new
    // generation request; the mapper will load the requested chapter's tree.
    setSelectedChapterTreeNodes([]);
    // Accepts partials for chapter/topic/concept
    let attempts: string[] = [];
    let defaultAttempt: string | null = null;
    let title = 'Generate';
    if (concept && concept.concept_name) {
      attempts = uniqueAttemptsForConcept(concept);
      defaultAttempt = attempts.length ? attempts[0] : null;
      title = `Generate — ${chapter.chapter_name} / ${topic.topic_name} / ${concept.concept_name}`;
    } else if (topic && topic.topic_name) {
      // For topic-level, aggregate attempts from all concepts under this topic if available
      // (This is a placeholder; you may want to aggregate from analytics data if available)
      title = `Generate — ${chapter.chapter_name} / ${topic.topic_name}`;
    } else if (chapter && chapter.chapter_name) {
      title = `Generate — ${chapter.chapter_name}`;
    }
    setOpenGenerator({
      title,
      chapter,
      topic,
      concept,
      attempts,
      selectedAttempt: defaultAttempt,
      count: 3,
      loading: false,
      generated: [],
      error: null,
      inspectLoading: false,
      resolvedAttemptLabel: null,
      availableQuestions: [],
      selectedNumbers: [],
      // Provide the current analytics scope so the modal can list chapters for this paper/subject
      // Use exactly the selected paper/subject from the hierarchy; avoid extra fallbacks so we never list all chapters.
      requestedPaperId: paperId || null,
      requestedSubjectId: subjectId || null,
    });
    if (defaultAttempt && concept && concept.concept_name) inspectAttempt(defaultAttempt, chapter, topic, concept);
  }

  // NOTE: Legacy inspectAttempt ("/resolve" endpoint) has been superseded by the
  // newer inspectAttempt below that hits "/inspect" and returns normalized
  // availableQuestions. Keeping only the newer implementation to avoid TS
  // duplicate function errors and to have a single source of truth.

  async function runConceptGeneration(chapterIdOverride?: string) {
    if (!openGenerator) return;
    // Prefer subjectId from parent; otherwise fall back to paperId; also consider chapterTree metadata
    const resolvedSubjectId = subjectId || chapterTree?.[0]?.subject_id || null;
    const resolvedPaperId = paperId || chapterTree?.[0]?.paper_id || null;
    if (!resolvedSubjectId && !resolvedPaperId) {
      setOpenGenerator(prev => prev ? { ...prev, error: 'Select a Subject or Paper to generate questions.' } : null);
      return;
    }
  const { chapter, topic, concept, selectedAttempt, count } = openGenerator;
  // Determine node context for backend
  const chapter_name = chapter?.chapter_name || null;
  const topic_name = topic?.topic_name || null;
  const concept_name = concept?.concept_name || null;
    if (!selectedAttempt) {
      setOpenGenerator(prev => prev ? { ...prev, error: 'Please select an attempt.' } : null);
      return;
    }
    const selectedNumbers = Array.isArray(openGenerator.selectedNumbers) ? openGenerator.selectedNumbers : [];
    const question_nos = selectedNumbers.length > 0
      ? selectedNumbers
      : (Array.isArray(concept?.questions) ? concept.questions : [])
          .filter((q: any) => String(q.attempt).trim().toLowerCase() === String(selectedAttempt).trim().toLowerCase())
          .map((q: any) => String(q.question_no))
          .filter(Boolean);
    const exemplar_questions = (Array.isArray(concept?.questions) ? concept.questions : [])
      .filter((question: any) =>
        String(question.attempt).trim().toLowerCase() === String(selectedAttempt).trim().toLowerCase() &&
        question_nos.includes(String(question.question_no))
      )
      .map((question: any) => String(question.question_text || "").trim())
      .filter(Boolean);
    if (question_nos.length === 0) {
      setOpenGenerator(prev => prev ? { ...prev, error: 'No question numbers selected or found for this attempt. Pick some from the list above.' } : prev);
      return;
    }
  console.log('[AnalyticsTable][runConceptGeneration] starting', {
    chapter_name,
    topic_name,
    concept_name,
    selectedAttempt,
    count,
    question_nos,
    existingSelectedNodeId: openGenerator.selectedNodeId,
    resolvedSubjectId,
    resolvedPaperId,
  });
  setOpenGenerator(prev => prev ? { ...prev, loading: true, error: null, generated: [], storeSelection: [], storeError: null, storeSuccess: null } : null);
    try {
      const res = await fetch('/api/analytics/generate-concept-practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectId: resolvedSubjectId,
          paperId: resolvedPaperId,
          chapter_name,
          topic_name,
          concept_name,
          attempt: selectedAttempt,
          question_nos,
          exemplar_questions,
          count,
          node_id: openGenerator.selectedNodeId || undefined,
          chapter_id: chapterIdOverride || openGenerator.selectedChapterId || undefined,
          analytics_chapter: {
            chapter_name,
            topics: (Array.isArray(chapter?.topics) ? chapter.topics : []).map((analyticsTopic: any) => ({
              topic_no: analyticsTopic.topic_no,
              topic_name: analyticsTopic.topic_name,
              concepts: (Array.isArray(analyticsTopic.concepts) ? analyticsTopic.concepts : []).map((analyticsConcept: any) => ({
                concept_name: analyticsConcept.concept_name,
              })),
              subtopics: (Array.isArray(analyticsTopic.subtopics) ? analyticsTopic.subtopics : []).map((analyticsSubtopic: any) => ({
                subtopic_name: analyticsSubtopic.subtopic_name,
                concepts: (Array.isArray(analyticsSubtopic.concepts) ? analyticsSubtopic.concepts : []).map((analyticsConcept: any) => ({
                  concept_name: analyticsConcept.concept_name,
                })),
              })),
            })),
          },
        })
      });
      const json = await res.json();
      console.log('[AnalyticsTable][generateConceptPractice][response]', {
        ok: res.ok,
        status: res.status,
        success: json?.success,
        node_id: json?.node_id,
        possibleNodes: Array.isArray(json?.possibleNodes) ? json.possibleNodes.map((n: any) => ({ id: n.id, title: n.title, node_type: n.node_type })) : undefined,
      });
      if (!res.ok || !json?.success) {
        // If node resolution failed, open chapter tree modal for manual mapping
        if (json?.error === 'CHAPTER_SELECTION_REQUIRED') {
          setOpenGenerator(prev => prev ? {
            ...prev,
            loading: false,
            error: null,
            showChapterTreeModal: true,
            requestedChapterName: chapter_name,
            requestedPaperId: resolvedPaperId,
            requestedSubjectId: resolvedSubjectId,
          } : null);
        } else if (json?.error === 'NODE_RESOLUTION_FAILED') {
          setOpenGenerator(prev => prev ? {
            ...prev,
            loading: false,
            error: 'Node name not matched',
            showChapterTreeModal: true,
            requestedChapterName: chapter_name,
            requestedPaperId: resolvedPaperId,
            requestedSubjectId: resolvedSubjectId,
          } : null);
        } else if (json?.possibleNodes && Array.isArray(json.possibleNodes) && json.possibleNodes.length > 0) {
          setOpenGenerator(prev => prev ? { ...prev, loading: false, error: json?.error || 'Generation failed.', possibleNodes: json.possibleNodes, showNodePicker: true } : null);
        } else {
          setOpenGenerator(prev => prev ? { ...prev, loading: false, error: json?.error || 'Generation failed.' } : null);
        }
      } else {
        const questions: string[] = json.questions || [];
        // If backend auto-matched a node, preserve it for later saving
        const resolvedNodeId: string | undefined = json.node_id || openGenerator.selectedNodeId;
        console.log('[AnalyticsTable][runConceptGeneration] success', {
          autoMatchedNodeId: json.node_id,
          previousSelectedNodeId: openGenerator.selectedNodeId,
          resolvedNodeId,
          questionsCount: questions.length,
        });
        setOpenGenerator(prev => prev ? {
          ...prev,
          loading: false,
          generated: questions,
          error: null,
          possibleNodes: undefined,
          showNodePicker: false,
          showChapterTreeModal: false,
          selectedNodeId: resolvedNodeId,
          storeSelection: questions.map(() => true),
          storeError: null,
          storeSuccess: null,
        } : null);
      }
    } catch (e: any) {
      setOpenGenerator(prev => prev ? { ...prev, loading: false, error: e?.message || 'Network error.' } : null);
    }
  }

  // Derive a simple attempts filter from analytics data for the selected node/paper
  const chatAttempts: string[] | undefined = useMemo(() => {
    if (!analyticsData || !Array.isArray(analyticsData)) return undefined;
    const s = new Set<string>();
    analyticsData.forEach((chapter) => {
      (Array.isArray(chapter.topics) ? chapter.topics : []).forEach((topic: any) => {
        const collect = (concepts: any[]) => {
          (Array.isArray(concepts) ? concepts : []).forEach((concept: any) => {
            const qs: any[] = Array.isArray(concept.questions) ? concept.questions : [];
            qs.forEach((q: any) => {
              if (q?.attempt) s.add(String(q.attempt));
            });
          });
        };
        if (Array.isArray(topic.subtopics) && topic.subtopics.length > 0) {
          topic.subtopics.forEach((sub: any) => collect(sub?.concepts || []));
        }
        collect(topic?.concepts || []);
      });
    });
    const arr = Array.from(s).filter(Boolean).sort((a, b) => b.localeCompare(a));
    return arr.length ? arr : undefined;
  }, [analyticsData]);

  // Helper to retry generation when the user has explicitly chosen a chapter_tree node
  async function runConceptGenerationWithNodeId(nodeId: string) {
    if (!openGenerator) return;
    const resolvedSubjectId = subjectId || chapterTree?.[0]?.subject_id || null;
    const resolvedPaperId = paperId || chapterTree?.[0]?.paper_id || null;
    if (!resolvedSubjectId && !resolvedPaperId) {
      setOpenGenerator(prev => prev ? { ...prev, error: 'Select a Subject or Paper to generate questions.' } : null);
      return;
    }
    const { chapter, topic, concept, selectedAttempt, count } = openGenerator;
    const chapter_name = chapter?.chapter_name || null;
    const topic_name = topic?.topic_name || null;
    const concept_name = concept?.concept_name || null;
    if (!selectedAttempt) {
      setOpenGenerator(prev => prev ? { ...prev, error: 'Please select an attempt.' } : null);
      return;
    }
    const selectedNumbers = Array.isArray(openGenerator.selectedNumbers) ? openGenerator.selectedNumbers : [];
    const question_nos = selectedNumbers.length > 0
      ? selectedNumbers
      : (Array.isArray(concept?.questions) ? concept.questions : [])
          .filter((q: any) => String(q.attempt).trim().toLowerCase() === String(selectedAttempt).trim().toLowerCase())
          .map((q: any) => String(q.question_no))
          .filter(Boolean);
    const exemplar_questions = (Array.isArray(concept?.questions) ? concept.questions : [])
      .filter((question: any) =>
        String(question.attempt).trim().toLowerCase() === String(selectedAttempt).trim().toLowerCase() &&
        question_nos.includes(String(question.question_no))
      )
      .map((question: any) => String(question.question_text || "").trim())
      .filter(Boolean);
    if (question_nos.length === 0) {
      setOpenGenerator(prev => prev ? { ...prev, error: 'No question numbers selected or found for this attempt. Pick some from the list above.' } : prev);
      return;
    }
  setOpenGenerator(prev => prev ? { ...prev, loading: true, error: null, storeError: null, storeSuccess: null } : null);
    try {
      const res = await fetch('/api/analytics/generate-concept-practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectId: resolvedSubjectId,
          paperId: resolvedPaperId,
          chapter_name,
          topic_name,
          concept_name,
          attempt: selectedAttempt,
          question_nos,
          exemplar_questions,
          count,
          node_id: nodeId,
          chapter_id: openGenerator.selectedChapterId || undefined,
        })
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        setOpenGenerator(prev => prev ? { ...prev, loading: false, error: json?.error || 'Generation failed.' } : null);
      } else {
        const questions: string[] = json.questions || [];
        setOpenGenerator(prev => prev ? {
          ...prev,
          loading: false,
          generated: questions,
          error: null,
          possibleNodes: undefined,
          showNodePicker: false,
          // Preserve the manually selected node id so it can be used when saving
          selectedNodeId: nodeId,
          storeSelection: questions.map(() => true),
          storeError: null,
          storeSuccess: null,
        } : null);
      }
    } catch (e: any) {
      setOpenGenerator(prev => prev ? { ...prev, loading: false, error: e?.message || 'Network error.' } : null);
    }
  }

  // Load existing PYP questions for a given attempt using pyp_papers -> pyp_questions
  async function inspectAttempt(
    attemptLabel: string,
    chapter: any,
    topic: any,
    concept: any
  ) {
    if (!attemptLabel) return;

    const resolvedSubjectId = subjectId || chapterTree?.[0]?.subject_id || null;
    const resolvedPaperId = paperId || chapterTree?.[0]?.paper_id || null;

    if (!resolvedSubjectId && !resolvedPaperId) {
      setOpenGenerator(prev => prev ? { ...prev, error: 'Select a Subject or Paper to inspect attempt.' } : prev);
      return;
    }

    setOpenGenerator(prev => prev ? { ...prev, inspectLoading: true, error: null } : prev);

    try {
      const res = await fetch('/api/analytics/generate-concept-practice/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectId: resolvedSubjectId,
          paperId: resolvedPaperId,
          attempt: attemptLabel,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json?.success) {
        setOpenGenerator(prev => prev ? { ...prev, inspectLoading: false, error: json?.error || 'Failed to load existing questions for this attempt.' } : prev);
        return;
      }

      const questions = Array.isArray(json.questions) ? json.questions : [];

      setOpenGenerator(prev => prev ? {
        ...prev,
        inspectLoading: false,
        availableQuestions: questions.map((q: any) => ({
          id: q.id,
          question_number: q.question_number,
          text: q.question_text,
          marks: q.marks,
        })),
        // Default: select all question numbers initially
        selectedNumbers: questions.map((q: any) => String(q.question_number)),
      } : prev);
    } catch (e: any) {
      setOpenGenerator(prev => prev ? { ...prev, inspectLoading: false, error: e?.message || 'Network error while loading questions.' } : prev);
    }
  }
  const [showChapterTreePanel, setShowChapterTreePanel] = useState(false);
  const [selectedChapterTreeNodes, setSelectedChapterTreeNodes] = useState<any[]>([]);
  const [panelSelectedNodeId, setPanelSelectedNodeId] = useState<string | null>(null);

  // Viewer for previously generated questions from pyp_generated_questions (by node_name + paper_id)
  const [openGenerated, setOpenGenerated] = useState<{
    title: string;
    loading: boolean;
    questions: any[];
  } | null>(null);
  // Cache which node_names have any generated questions so we can show a dynamic dot on the View button
  const [generatedPresence, setGeneratedPresence] = useState<Record<string, boolean>>({});

  // Simple helper: fetch generated questions for a given node_name within this paper
  async function viewGenerated(nodeName: string, title?: string) {
    if (!nodeName) return;

    const resolvedPaperId = paperId || chapterTree?.[0]?.paper_id || null;
    if (!resolvedPaperId) return;

    const displayTitle = title || `Generated questions – ${nodeName}`;

    setOpenGenerated({
      title: displayTitle,
      loading: true,
      questions: [],
    });

    try {
      const res = await fetch('/api/analytics/generated-by-node', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paperId: resolvedPaperId,
          nodeName,
          limit: 200,
        }),
      });

      const json = await res.json();
      const questions: any[] = Array.isArray(json.questions) ? json.questions : [];

      // Update cache for dynamic dot: true if this node_name has any generated questions
      const key = String(nodeName).trim().toLowerCase();
      setGeneratedPresence(prev => ({ ...prev, [key]: questions.length > 0 }));

      setOpenGenerated({
        title: displayTitle,
        loading: false,
        questions,
      });
    } catch (e) {
      console.error('[AnalyticsTable][viewGenerated] error', e);
      setOpenGenerated({
        title: displayTitle,
        loading: false,
        questions: [],
      });
    }
  }

  async function storeGeneratedQuestions() {
    if (!openGenerator || !Array.isArray(openGenerator.generated) || openGenerator.generated.length === 0) return;

    const resolvedSubjectId = subjectId || chapterTree?.[0]?.subject_id || null;
    const resolvedPaperId = paperId || chapterTree?.[0]?.paper_id || null;

    if (!resolvedPaperId) {
      setOpenGenerator(prev => prev ? { ...prev, storeError: 'No paper selected for saving.' } : prev);
      return;
    }

    if (!openGenerator.selectedNodeId) {
      setOpenGenerator(prev => prev ? { ...prev, storeError: 'Please map this generation to a chapter tree node before saving.' } : prev);
      return;
    }

    setOpenGenerator(prev => prev ? { ...prev, storeLoading: true, storeError: null, storeSuccess: null } : prev);

    try {
      const res = await fetch('/api/analytics/generate-concept-practice/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          node_id: openGenerator.selectedNodeId,
          paper_id: resolvedPaperId,
          subject_id: resolvedSubjectId,
          attempt: openGenerator.selectedAttempt || openGenerator.attempts[0] || null,
          type: (openGenerator as any)?.type || null,
          question_types: (openGenerator as any)?.question_types || null,
          questions: openGenerator.generated,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json?.success) {
        setOpenGenerator(prev => prev ? { ...prev, storeLoading: false, storeError: json?.error || 'Failed to save questions.' } : prev);
      } else {
        setOpenGenerator(prev => prev ? { ...prev, storeLoading: false, storeSuccess: 'Questions saved successfully.' } : prev);
      }
    } catch (e: any) {
      setOpenGenerator(prev => prev ? { ...prev, storeLoading: false, storeError: e?.message || 'Network error while saving questions.' } : prev);
    }
  }

  // (Legacy practice-set based viewer removed in favour of simple node_name + paper_id API)

  console.log('[AnalyticsTable][render] openGenerator', {
    hasOpenGenerator: !!openGenerator,
    showChapterTreeModal: openGenerator?.showChapterTreeModal,
    requestedPaperId: openGenerator?.requestedPaperId,
    requestedSubjectId: openGenerator?.requestedSubjectId,
    requestedChapterName: openGenerator?.requestedChapterName,
  });

  console.log('[AnalyticsTable][render] chapterTree vs selectedChapterTreeNodes', {
    chapterTreeCount: Array.isArray(chapterTree) ? chapterTree.length : null,
    selectedChapterTreeNodesCount: Array.isArray(selectedChapterTreeNodes) ? selectedChapterTreeNodes.length : null,
    firstSelectedNode: Array.isArray(selectedChapterTreeNodes) && selectedChapterTreeNodes.length
      ? selectedChapterTreeNodes[0]
      : null,
  });

  return (
    <div className="space-y-4">
      {/* Attempt Viewer Drawer */}
      <AttemptViewer
        openAttempt={openAttempt}
        onClose={() => setOpenAttempt(null)}
        onOpenQuestion={(payload) => void openAnalyticsQuestion(payload)}
      />
      {/* Practice Drawer */}
      <PracticeDrawer
        openPractice={openPractice}
        onClose={() => setOpenPractice(null)}
      />
      {openChatPractice && (
        <ChatPracticePanel
          scope={openChatPractice.scope}
          nodeId={openChatPractice.nodeId}
          title={openChatPractice.title}
          conceptNodeIds={openChatPractice.conceptNodeIds}
          onCloseAction={() => setOpenChatPractice(null)}
        />
      )}
      {/* Generated questions viewer (from pyp_generated_questions by node_name) */}
      <GeneratedViewer
        openGenerated={openGenerated}
        onClose={() => setOpenGenerated(null)}
      />
  {/* Generator / Refine Modal */}
  <GeneratorModal
        openGenerator={openGenerator}
        chapterTree={chapterTree}
        selectedChapterTreeNodes={selectedChapterTreeNodes}
        setSelectedChapterTreeNodesAction={setSelectedChapterTreeNodes}
        onCloseAction={() => setOpenGenerator(null)}
        onChangeAction={(updater) => {
          setOpenGenerator(prev => {
            if (!prev) return prev;
            const next = updater(prev);
            console.log('[AnalyticsTable][onChangeAction]', { prev, next });
            return next ? { ...next } : next;
          });
        }}
        onRunGenerationAction={runConceptGeneration}
        onRunGenerationWithNodeIdAction={runConceptGenerationWithNodeId}
        onInspectAttemptAction={inspectAttempt}
        onStoreGeneratedQuestionsAction={storeGeneratedQuestions}
        onOpenChapterTreeForChapterAction={async (chapterId: string) => {
          // Called from the chapters list in the modal: chapterId is a chapters.id value.
          console.log('[AnalyticsTable][OpenChapterTree] chapter clicked', { chapterId });

          try {
            const { data, error } = await supabase
              .from('chapter_tree')
              .select('*')
              .eq('chapter_id', chapterId);

            console.log('[AnalyticsTable][OpenChapterTree] supabase result', {
              chapterId,
              error,
              rowCount: Array.isArray(data) ? data.length : null,
              sampleRow: Array.isArray(data) && data.length ? data[0] : null,
            });

            if (error) {
              console.warn('[AnalyticsTable][OpenChapterTree] error fetching chapter_tree', error);
              setSelectedChapterTreeNodes([]);
              setOpenGenerator(prev => prev ? {
                ...prev,
                chapterTreeLoadError: `Could not load this chapter tree: ${error.message}`,
              } : prev);
              } else {
              const rows = (data || []) as any[];
              const tree = buildChapterTreeFromRows(rows);
              console.log('[AnalyticsTable][OpenChapterTree] built tree', {
                chapterId,
                nodesCount: Array.isArray(tree) ? tree.length : null,
                firstNode: Array.isArray(tree) && tree.length ? tree[0] : null,
              });
              setSelectedChapterTreeNodes(tree);
              setOpenGenerator(prev => prev ? {
                ...prev,
                selectedChapterId: chapterId,
                chapterTreeLoadError: rows.length === 0
                  ? null
                  : null,
              } : prev);
              console.log('[AnalyticsTable][OpenChapterTree] setSelectedChapterTreeNodes called', {
                chapterId,
                treeLength: Array.isArray(tree) ? tree.length : null,
              });
              if (rows.length === 0) {
                // The user has manually mapped the analytics chapter to this
                // database chapter. Generation will create its tree first.
                await runConceptGeneration(chapterId);
              }
            }
          } catch (e) {
            console.warn('[AnalyticsTable][OpenChapterTree] exception fetching chapter_tree', e);
            setSelectedChapterTreeNodes([]);
            setOpenGenerator(prev => prev ? {
              ...prev,
              chapterTreeLoadError: e instanceof Error ? e.message : 'Could not load this chapter tree.',
            } : prev);
          }

        }}
      />
      {/* Question Modal/Drawer */}
      <QuestionModal
        openQuestion={openQuestion}
        onClose={() => setOpenQuestion(null)}
      />
      {/* Layout: tree side panel + main analytics content */}
      <div className="flex gap-4 items-start">
        {showChapterTreePanel && (
          <ChapterTreePanel
            chapterTree={chapterTree}
            selectedChapterTreeNodes={selectedChapterTreeNodes}
            panelSelectedNodeId={panelSelectedNodeId}
            setPanelSelectedNodeId={setPanelSelectedNodeId}
            setOpenGenerator={setOpenGenerator}
            runConceptGenerationWithNodeId={runConceptGenerationWithNodeId}
            panelRef={panelRef}
          />
        )}
        <div className="flex-1 space-y-2">
          <div className="flex justify-end">
            <button
              type="button"
              className="text-xs px-2 py-1 border rounded bg-white hover:bg-gray-50"
              onClick={() => {
                console.log('[AnalyticsTable][toggleChapterTreePanel]', {
                  previous: showChapterTreePanel,
                  next: !showChapterTreePanel,
                  selectedChapterTreeNodesCount: Array.isArray(selectedChapterTreeNodes) ? selectedChapterTreeNodes.length : null,
                });
                setShowChapterTreePanel(v => !v);
              }}
            >
              {showChapterTreePanel ? 'Hide chapter tree' : 'Show chapter tree'}
            </button>
          </div>
  {groupChaptersByName(analyticsData).map((chapter: AnalyticsJson, idx: number) => (
        <div key={`${chapter.chapter_no}-${idx}`} className="rounded-lg shadow bg-white p-4">
          <div
            className="flex items-center justify-between cursor-pointer hover:bg-blue-50 rounded px-2 py-2 transition"
            onClick={() => {
              setExpandedChapter(prev => {
                const next = { ...prev, [idx]: !prev[idx] };
                // Only reset expandedTopic if opening (not closing)
                if (!prev[idx]) {
                  setExpandedTopic(et => ({ ...et, [idx]: {} }));
                }
                return next;
              });
            }}
          >
            <div className="flex items-center gap-2">
              {expandedChapter[idx] ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              <span className="font-semibold text-lg">{chapter.chapter_name}</span>
            </div>
          </div>
          {expandedChapter[idx] && (
            <div className="pl-6 pt-2">
              <div className="mb-2 flex flex-wrap gap-2">
                <button
                  className="text-xs px-2 py-1 border rounded bg-green-50 hover:bg-green-100 text-green-700"
                  onClick={(e) => { e.stopPropagation(); practiceChapter(chapter); }}
                >Practice Chapter</button>
                <button
                  className="text-xs px-2 py-1 border rounded bg-blue-50 hover:bg-blue-100 text-blue-700"
                  onClick={(e) => { e.stopPropagation(); practiceChapterChat(chapter); }}
                >Chat Practice</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 mb-4">
                {Object.entries(getChapterYearSummary(chapter)).sort((a, b) => b[0].localeCompare(a[0])).map(([year, data]) => (
                  <div
                    key={year}
                    className="rounded border bg-blue-50 p-2 flex flex-col gap-1 cursor-pointer hover:bg-blue-100"
                                                                                                                                                         onClick={() => openAttemptViewerForChapter(chapter, year)}
                  >
                    <div className="flex items-center gap-2">
                      <span className="bg-blue-600 text-white text-xs rounded-full px-2 py-0.5">{year}</span>
                      <span className="text-xs text-gray-600">Questions: <span className="font-bold">{data.count}</span></span>
                      <span className="text-xs text-gray-600">Marks: <span className="font-bold">{String(data.marks)}</span></span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="divide-y divide-blue-100">
                {Array.isArray(chapter.topics) && chapter.topics.length > 0 ? chapter.topics.map((topic: any, tIdx: number) => {
                  const baseKey = (typeof topic.topic_no === 'number' && !isNaN(topic.topic_no))
                    ? String(topic.topic_no)
                    : (topic.topic_name || '').trim().toLowerCase();
                  // Ensure per-item uniqueness even if multiple papers share the same topic
                  const uniqueKey = `${baseKey}|${tIdx}`;
                  return (
                    <div key={uniqueKey} className="py-2">
                      <div
                        className="flex items-center gap-2 cursor-pointer hover:bg-blue-100 rounded px-2 py-1"
                        onClick={() => setExpandedTopic(prev => ({
                          ...prev,
                          [idx]: {
                            ...(prev[idx] || {}),
                            [uniqueKey]: !(prev[idx]?.[uniqueKey])
                          }
                        }))}
                      >
                        {expandedTopic[idx]?.[uniqueKey] ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        <span className="font-medium text-blue-900">{topic.topic_name}</span>
                        <div className="ml-auto flex items-center gap-2">
                          <button
                            className="text-xs px-2 py-0.5 border rounded bg-green-50 hover:bg-green-100 text-green-700"
                            onClick={(e) => { e.stopPropagation(); practiceTopic(chapter, topic); }}
                          >Practice</button>
                          <button
                            className="text-xs px-2 py-0.5 border rounded bg-blue-50 hover:bg-blue-100 text-blue-700"
                            onClick={(e) => { e.stopPropagation(); practiceTopicChat(chapter, topic); }}
                          >Chat</button>
                          <button
                            className="text-[10px] px-2 py-0.5 rounded border bg-gray-50 hover:bg-gray-100 text-gray-700 flex items-center gap-1"
                            title="View generated questions for this topic (if any)"
                            onClick={(e) => {
                              e.stopPropagation();
                              console.log('[AnalyticsTable][ViewGenerated] topic clicked', { topic_name: topic.topic_name });
                              viewGenerated(topic.topic_name, `Generated questions – ${topic.topic_name}`);
                            }}
                          >
                            <span
                              className={`inline-block w-1.5 h-1.5 rounded-full ${generatedPresence[String(topic.topic_name || '').trim().toLowerCase()] ? 'bg-green-500' : 'bg-gray-300'}`}
                            />
                            View
                          </button>
                        </div>
                      </div>
                      {expandedTopic[idx]?.[uniqueKey] && (
                        <div className="pl-6 pt-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 mb-2">
                            {Object.entries(getTopicYearSummary(topic)).sort((a, b) => b[0].localeCompare(a[0])).map(([year, data]) => (
                              <div
                                key={year}
                                className="rounded border bg-blue-100 p-2 flex flex-col gap-1 cursor-pointer hover:bg-blue-200"
                                onClick={() => openAttemptViewerForTopic(chapter, topic, year)}
                                title={`View all questions for ${year} in topic ${topic.topic_name}`}
                              >
                                <div className="flex items-center gap-2">
                                  <span className="bg-blue-600 text-white text-xs rounded-full px-2 py-0.5">{year}</span>
                                  <span className="text-xs text-gray-600">Questions: <span className="font-bold">{data.count}</span></span>
                                  <span className="text-xs text-gray-600">Marks: <span className="font-bold">{String(data.marks)}</span></span>
                                </div>
                              </div>
                            ))}
                          </div>
                          {/* Render subtopics if present, else concepts directly */}
                          {Array.isArray(topic.subtopics) && topic.subtopics.length > 0 ? (
                            <div className="divide-y divide-blue-200">
                              {topic.subtopics.map((sub: any, sIdx: number) => (
                                <div key={`${sub.subtopic_name}-${sIdx}`} className="py-2">
                                  <div className="flex items-center gap-2">
                                    <div className="font-semibold text-blue-700">{sub.subtopic_name}</div>
                                  </div>
                                  <div className="divide-y divide-blue-100 mt-1">
                                    {sub.concepts && sub.concepts.length > 0 ? sub.concepts.map((concept: any) => (
                                      <div key={concept.concept_name} className="py-1">
                                        <div className="flex items-center gap-2">
                                          <div className="font-semibold text-blue-700">{concept.concept_name} <span className="text-xs text-gray-500">({concept.times_asked} times)</span></div>
                                          <div className="ml-auto flex items-center gap-2">
                                            <button
                                              className="text-xs px-2 py-0.5 border rounded bg-green-50 hover:bg-green-100 text-green-700"
                                              onClick={(e) => { e.stopPropagation(); practiceConcept(chapter, topic, concept); }}
                                            >Practice</button>
                                            <button
                                              className="text-xs px-2 py-0.5 border rounded bg-blue-50 hover:bg-blue-100 text-blue-700"
                                              onClick={(e) => { e.stopPropagation(); practiceConceptChat(chapter, topic, concept); }}
                                            >Chat</button>
                                            <button
                                              className="text-xs px-2 py-0.5 border rounded bg-purple-50 hover:bg-purple-100 text-purple-700"
                                              onClick={(e) => { e.stopPropagation(); openGenerateModal(chapter, topic, concept); }}
                                            >Generate</button>
                                            <button
                                              className="text-[10px] px-2 py-0.5 rounded border bg-gray-50 hover:bg-gray-100 text-gray-700 flex items-center gap-1"
                                              title="View generated questions for this concept (if any)"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                console.log('[AnalyticsTable][ViewGenerated] concept (subtopic) clicked', { concept_name: concept.concept_name });
                                                viewGenerated(concept.concept_name, `Generated questions – ${concept.concept_name}`);
                                              }}
                                            >
                                              <span
                                                className={`inline-block w-1.5 h-1.5 rounded-full ${generatedPresence[String(concept.concept_name || '').trim().toLowerCase()] ? 'bg-green-500' : 'bg-gray-300'}`}
                                              />
                                              View
                                            </button>
                                          </div>
                                        </div>
                                        <div className="flex flex-wrap gap-2 mt-1">
                                          {concept.questions && concept.questions.length > 0 ? concept.questions.map((q: any, qIdx: number) => (
                                            <button
                                              key={qIdx}
                                              className="bg-blue-200 text-blue-900 rounded px-2 py-0.5 text-xs font-mono hover:bg-blue-300 transition cursor-pointer"
                                              style={{ outline: 'none', border: 'none' }}
                                              onClick={() => void openAnalyticsQuestion({ question: q, concept, topic, chapter })}
                                            >
                                              {q.question_no}
                                              <span className="ml-1 text-gray-600">{q.attempt}, {typeof q.marks === 'number' && !isNaN(q.marks) ? q.marks : 0}m</span>
                                            </button>
                                          )) : <span className="text-xs text-gray-400">No questions</span>}
                                        </div>
                                      </div>
                                    )) : <span className="text-xs text-gray-400">No concepts</span>}
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="divide-y divide-blue-200">
                              {topic.concepts && topic.concepts.length > 0 ? topic.concepts.map((concept: any) => (
                                <div key={concept.concept_name} className="py-1">
                                  <div className="flex items-center gap-2">
                                    <div className="font-semibold text-blue-700">{concept.concept_name} <span className="text-xs text-gray-500">({concept.times_asked} times)</span></div>
                                    <div className="ml-auto flex items-center gap-2">
                                      <button
                                        className="text-xs px-2 py-0.5 border rounded bg-green-50 hover:bg-green-100 text-green-700"
                                        onClick={(e) => { e.stopPropagation(); practiceConcept(chapter, topic, concept); }}
                                      >Practice</button>
                                      <button
                                        className="text-xs px-2 py-0.5 border rounded bg-blue-50 hover:bg-blue-100 text-blue-700"
                                        onClick={(e) => { e.stopPropagation(); practiceConceptChat(chapter, topic, concept); }}
                                      >Chat</button>
                                      <button
                                        className="text-xs px-2 py-0.5 border rounded bg-purple-50 hover:bg-purple-100 text-purple-700"
                                        onClick={(e) => { e.stopPropagation(); openGenerateModal(chapter, topic, concept); }}
                                      >Generate</button>
                                      <button
                                        className="text-[10px] px-2 py-0.5 rounded border bg-gray-50 hover:bg-gray-100 text-gray-700 flex items-center gap-1"
                                        title="View generated questions for this concept (if any)"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          console.log('[AnalyticsTable][ViewGenerated] concept clicked', { concept_name: concept.concept_name });
                                          viewGenerated(concept.concept_name, `Generated questions – ${concept.concept_name}`);
                                        }}
                                      >
                                        <span
                                          className={`inline-block w-1.5 h-1.5 rounded-full ${generatedPresence[String(concept.concept_name || '').trim().toLowerCase()] ? 'bg-green-500' : 'bg-gray-300'}`}
                                        />
                                        View
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex flex-wrap gap-2 mt-1">
                                    {concept.questions && concept.questions.length > 0 ? concept.questions.map((q: any, qIdx: number) => (
                                      <button
                                        key={qIdx}
                                        className="bg-blue-200 text-blue-900 rounded px-2 py-0.5 text-xs font-mono hover:bg-blue-300 transition cursor-pointer"
                                        style={{ outline: 'none', border: 'none' }}
                                        onClick={() => void openAnalyticsQuestion({ question: q, concept, topic, chapter })}
                                      >
                                        {q.question_no}
                                        <span className="ml-1 text-gray-600">{q.attempt}, {typeof q.marks === 'number' && !isNaN(q.marks) ? q.marks : 0}m</span>
                                      </button>
                                    )) : <span className="text-xs text-gray-400">No questions</span>}
                                  </div>
                                </div>
                              )) : <span className="text-xs text-gray-400">No concepts</span>}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }) : <span className="text-xs text-gray-400">No topics</span>}
              </div>
            </div>
          )}
        </div>
      ))}
        </div>
      </div>
    </div>
  );
}
