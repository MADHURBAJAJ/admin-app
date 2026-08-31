"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Loader2,
  Pencil,
  Trash2,
  Wand2,
  CheckCircle2,
  Eye
  , ChevronDown, ChevronRight
} from "lucide-react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

import { Textarea } from "@/components/ui/textarea";

type Question = {
  id: string;
  question_number: string;
  question_text: string;
  marks: number | null;
  section: string | null;
  difficulty_level: string | null;
};

type TopicsJson = {
  topics: string[];
  subtopics: string[];
  concepts: string[];
};

type AnalysisCache = {
  analysisText: string;
  topicsJson?: TopicsJson;   // allow undefined until extracted
  isSaved: boolean;
};


type MapTabProps = {
  paperId?: string; // optional
  subjectId?: string; // optional
  expandQuestionId?: string | null; // optional, for deep-linking
};

export default function MapTab({ paperId, subjectId, expandQuestionId }: MapTabProps) {
  // Track which questions are currently generating practice questions
  const [practiceLoadingIds, setPracticeLoadingIds] = useState<Set<string>>(new Set());
  // On mount, if expandQuestionId is provided, open the mapping panel for that question
  useEffect(() => {
    if (expandQuestionId) {
      setMappingPanelOpen((prev) => ({ ...(prev || {}), [expandQuestionId]: true }));
    }
  }, [expandQuestionId]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  const [analysisCache, setAnalysisCache] = useState<
    Record<string, AnalysisCache | undefined>
  >({});
  // store structured chapter mapping results per question
  const [mappingResults, setMappingResults] = useState<Record<string, { linked: string[]; chapter_mappings: Record<string, any[]>; meta?: Record<string, any> }>>({});
  // per-question local edits / selections for suggestions
  const [mappingSelections, setMappingSelections] = useState<Record<string, Record<string, Record<number, { node_id: string; title: string }>>>>({});
  // which mappings the user has checked to save
  const [mappingChecked, setMappingChecked] = useState<Record<string, Record<string, Record<number, boolean>>>>({});
  // whether the mapping panel is open for a given question
  const [mappingPanelOpen, setMappingPanelOpen] = useState<Record<string, boolean>>({});
  // per-question per-chapter collapse state
  const [mappingChapterOpen, setMappingChapterOpen] = useState<Record<string, Record<string, boolean>>>({});
  const [useCheapModel, setUseCheapModel] = useState(false);
  const [saveResults, setSaveResults] = useState<any | null>(null);
  const [saveResultsOpen, setSaveResultsOpen] = useState(false);

  function normalizeText(s: string | null | undefined) {
    return (s || "").toString().trim().toLowerCase();
  }

  function similarity(a: string, b: string) {
    // Levenshtein-based similarity (1 - dist/maxLen)
    a = normalizeText(a);
    b = normalizeText(b);
    if (!a || !b) return 0;
    const la = a.length, lb = b.length;
    const max = Math.max(la, lb);
    const d = levenshtein(a, b);
    return max === 0 ? 1 : Math.max(0, 1 - d / max);
  }

  function levenshtein(s: string, t: string) {
    const n = s.length;
    const m = t.length;
    if (n === 0) return m;
    if (m === 0) return n;
    const v0 = new Array(m + 1).fill(0);
    const v1 = new Array(m + 1).fill(0);
    for (let j = 0; j <= m; j++) v0[j] = j;
    for (let i = 0; i < n; i++) {
      v1[0] = i + 1;
      for (let j = 0; j < m; j++) {
        const cost = s[i] === t[j] ? 0 : 1;
        v1[j + 1] = Math.min(v1[j] + 1, v0[j + 1] + 1, v0[j] + cost);
      }
      for (let j = 0; j <= m; j++) v0[j] = v1[j];
    }
    return v1[m];
  }

  // Apply a selected suggestion node to the mapping: replace concept text with node title and record node_id
  function applySuggestionToMapping(questionId: string, chapterKey: string, mappingIndex: number, node: { id: string; title: string }) {
    setMappingResults((prev) => {
      const copy = { ...prev } as any;
      const entry = copy[questionId];
      if (!entry) return prev;
      const arr = entry.chapter_mappings[chapterKey] || [];
      if (!arr[mappingIndex]) return prev;
      arr[mappingIndex].concept = node.title;
      // record matched node id in a side structure
      setMappingSelections((ms) => {
        const msCopy = { ...ms };
        msCopy[questionId] = msCopy[questionId] || {};
        msCopy[questionId][chapterKey] = msCopy[questionId][chapterKey] || {};
        msCopy[questionId][chapterKey][mappingIndex] = { node_id: node.id, title: node.title };
        return msCopy;
      });
      return copy;
    });
  }

  // Remove a specific mapping entry for a question/chapter at index
  function removeMapping(questionId: string, chapterKey: string, mappingIndex: number) {
    setMappingResults((prev) => {
      const copy: any = { ...(prev || {}) };
      const entry = copy[questionId];
      if (!entry) return prev;
      const arr = (entry.chapter_mappings && entry.chapter_mappings[chapterKey]) ? [...entry.chapter_mappings[chapterKey]] : null;
      if (!arr) return prev;
      if (mappingIndex < 0 || mappingIndex >= arr.length) return prev;
      arr.splice(mappingIndex, 1);
      // write back
      copy[questionId] = { ...entry, chapter_mappings: { ...(entry.chapter_mappings || {}), [chapterKey]: arr } };
      return copy;
    });

    // adjust mappingChecked and mappingSelections to shift indexes down for later items
    setMappingChecked((prev) => {
      const copy: any = { ...(prev || {}) };
      if (!copy[questionId] || !copy[questionId][chapterKey]) return copy;
      const map = { ...(copy[questionId][chapterKey] || {}) };
      const newMap: Record<number, boolean> = {};
      Object.keys(map).map((k) => Number(k)).sort((a, b) => a - b).forEach((k) => {
        if (k < mappingIndex) newMap[k] = map[k];
        else if (k > mappingIndex) newMap[k - 1] = map[k];
      });
      copy[questionId][chapterKey] = newMap;
      return copy;
    });

    setMappingSelections((prev) => {
      const copy: any = { ...(prev || {}) };
      if (!copy[questionId] || !copy[questionId][chapterKey]) return copy;
      const map = { ...(copy[questionId][chapterKey] || {}) };
      const newMap: Record<number, any> = {};
      Object.keys(map).map((k) => Number(k)).sort((a, b) => a - b).forEach((k) => {
        if (k < mappingIndex) newMap[k] = map[k];
        else if (k > mappingIndex) newMap[k - 1] = map[k];
      });
      copy[questionId][chapterKey] = newMap;
      return copy;
    });

    toast.success("Mapping removed");
  }

  // Per-question status flags
  const [analysingIds, setAnalysingIds] = useState<Set<string>>(new Set());
  const [savingIds, setSavingIds] = useState<Set<string>>(new Set());
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Bulk mode
  const [bulkMode, setBulkMode] = useState<null | "analyse" | "save" | "delete">(null);
  const [bulkProgress, setBulkProgress] = useState(0);
  const [bulkLog, setBulkLog] = useState<string[]>([]);

  // Edit modal
  const [editOpen, setEditOpen] = useState(false);
  const [editQuestionId, setEditQuestionId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  // View modal
  const [viewOpen, setViewOpen] = useState(false);
  const [viewText, setViewText] = useState("");


  /* =========================================================
     LOAD QUESTIONS
  ========================================================== */
  

  useEffect(() => {
    console.log("🔵 DEBUG: MapTab mounted with:", { paperId, subjectId });

    const loadQuestions = async () => {
      if (!paperId && !subjectId) {
        console.log("🔵 DEBUG: No paperId/subjectId → SKIP");
        return;
      }

      console.log("🔵 DEBUG: Loading questions…");

      setLoadingQuestions(true);

      let query = supabase.from("pyp_questions").select("*");
      if (paperId) query = query.eq("pyp_paper_id", paperId);
      else if (subjectId) query = query.eq("subject_id", subjectId);

      const { data, error } = await query.order("question_order", {
        ascending: true,
      });

      if (error) {
        console.error("❌ Failed to load questions:", error);
        toast.error("Failed to load questions");
      } else {
        console.log("🔵 DEBUG: Questions loaded:", data);
        setQuestions(data || []);
      }

      setLoadingQuestions(false);

      // LOAD ANALYSIS
      await loadSavedData();

      // LOAD CHAPTERS for the curriculum hierarchy (paper/subject)
      try {
        await loadChaptersForHierarchy();
      } catch (err) {
        console.warn("Failed to load chapters for hierarchy:", err);
      }
    };

    loadQuestions();
  }, [paperId, subjectId]);
 

/* =========================================================
     LOAD SAVED DATA
  ========================================================== */  
  
  const loadSavedData = async () => {
    if (!paperId && !subjectId) return;

    const url = paperId
      ? `/api/pyp/analyse/get-all?paper_id=${paperId}`
      : `/api/pyp/analyse/get-all?subject_id=${subjectId}`;

    console.log("🔵 DEBUG: Fetching saved analysis via:", url);

    const res = await fetch(url);
    const json = await res.json();

    console.log("🔵 DEBUG: Saved analysis response:", json);

    if (!res.ok) {
      console.error("❌ Error loading saved analysis:", json.error);
      return;
    }

    const saved = json.data || [];
    console.log("🔵 DEBUG: Parsed saved rows:", saved);

    const cache: Record<string, AnalysisCache> = {};

    saved.forEach((row: any) => {
      if (!row.question_id) {
        console.log("⚠️ WARNING: Row missing question_id:", row);
        return;
      }

      // Coerce question_id to string to match question.id keys
      const qid = String(row.question_id);
      cache[qid] = {
        analysisText: row.analysis_text,
        topicsJson: row.topics_json ?? undefined,
        isSaved: true,
      };
    });

    console.log("🔵 DEBUG: Final constructed cache:", cache);

    setAnalysisCache(cache);
  };



  /* =========================================================
     HELPERS
  ========================================================== */
  // Chapters for the selected curriculum hierarchy (paper/subject)
  const [chaptersList, setChaptersList] = useState<{ id: string; chapter_name: string }[]>([]);
  const [flattenedChapters, setFlattenedChapters] = useState<{ id: string; chapter_name: string; numberPrefix?: string; displayName?: string }[]>([]);
  const [chaptersTree, setChaptersTree] = useState<any[]>([]);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);
  // control collapse state for the chapters list container
  const [chapterListOpen, setChapterListOpen] = useState(true);

  // UI persistence keys and helpers (localStorage)
  const storageKey = `maptab-ui:${paperId ? `paper:${paperId}` : subjectId ? `subject:${subjectId}` : 'global'}`;

  const loadUIStateFromLocalStorage = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.chapterListOpen === 'boolean') setChapterListOpen(parsed.chapterListOpen);
      if (parsed.mappingPanelOpen && typeof parsed.mappingPanelOpen === 'object') setMappingPanelOpen(parsed.mappingPanelOpen);
      if (parsed.mappingChapterOpen && typeof parsed.mappingChapterOpen === 'object') setMappingChapterOpen(parsed.mappingChapterOpen);
    } catch (err) {
      console.warn('Failed to load MapTab UI state from localStorage', err);
    }
  };

  const saveUIStateToLocalStorage = () => {
    try {
      const payload = {
        chapterListOpen,
        mappingPanelOpen,
        mappingChapterOpen,
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
    } catch (err) {
      console.warn('Failed to save MapTab UI state to localStorage', err);
    }
  };

  // Load persisted UI state when paper/subject changes or on mount
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') loadUIStateFromLocalStorage();
    } catch (err) {
      console.warn('Error loading UI state', err);
    }
  }, [paperId, subjectId]);

  // Persist UI state whenever relevant pieces change
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') saveUIStateToLocalStorage();
    } catch (err) {
      console.warn('Error saving UI state', err);
    }
  }, [chapterListOpen, mappingPanelOpen, mappingChapterOpen]);

    async function loadChaptersForHierarchy() {
      try {
        setChaptersList([]);
        setSelectedChapterId(null);

        let effectiveSubjectId: string | null = null;
        let effectivePaperId: string | null = null;

        if (paperId) {
          const { data: pmeta } = await supabase
            .from("pyp_papers")
            .select("paper_id, subject_id")
            .eq("id", paperId)
            .maybeSingle();

          if (pmeta) {
            effectivePaperId = pmeta.paper_id || null;
            effectiveSubjectId = pmeta.subject_id || null;
          }
        } else if (subjectId) {
          effectiveSubjectId = subjectId;
        }

        if (!effectiveSubjectId && !effectivePaperId) return;

        let q = supabase.from("chapters").select("id, chapter_name, chapter_number, parent_id, level, chapter_summary");
        if (effectiveSubjectId) q = q.eq("subject_id", effectiveSubjectId);
        else if (effectivePaperId) q = q.eq("paper_id", effectivePaperId);

        const { data: chapterRows, error } = await q.order("chapter_number", { ascending: true });
        if (error) {
          console.error("Failed to load chapters for hierarchy:", error);
          return;
        }

  const rows = (chapterRows || []) as any[];

        // Build tree from parent_id relationships
        const byId: Record<string, any> = {};
        rows.forEach((r) => (byId[r.id] = { ...r, children: [] }));
        const roots: any[] = [];
        rows.forEach((r) => {
          if (r.parent_id && byId[r.parent_id]) byId[r.parent_id].children.push(byId[r.id]);
          else roots.push(byId[r.id]);
        });

        // store the hierarchical tree for rendering (preserve DB indentation)
        setChaptersTree(roots);

        // Flatten with numbering like ChapterList.renderNodes
        const flat: any[] = [];
        function walk(nodes: any[], prefix = "") {
          nodes.forEach((n: any, idx: number) => {
            const numberPrefix = prefix ? `${prefix}.${idx + 1}` : `${idx + 1}`;
            // attach numberPrefix to the node so hierarchical renderer can use it
            n.numberPrefix = numberPrefix;
            flat.push({ id: n.id, chapter_name: n.chapter_name, chapter_number: n.chapter_number, numberPrefix, node: n });
            if (n.children && n.children.length) walk(n.children, numberPrefix);
          });
        }
        walk(roots);

        // Attach small tree preview (first few nodes) per chapter
        try {
          const chapterIds = rows.map((r) => r.id);
          if (chapterIds.length) {
            const { data: treeRows } = await supabase
              .from("chapter_tree")
              .select("chapter_id, node_path, title")
              .in("chapter_id", chapterIds)
              .order("node_path", { ascending: true });

            const grouped: Record<string, any[]> = {};
            (treeRows || []).forEach((tr: any) => {
              grouped[tr.chapter_id] = grouped[tr.chapter_id] || [];
              grouped[tr.chapter_id].push(tr);
            });

            const enriched = flat.map((f) => {
              const nodes = grouped[f.id] || [];
              const previewLines = nodes.slice(0, 6).map((n: any) => `${n.node_path} ${n.title}`);
              const base = `${f.numberPrefix} ${f.chapter_name}`;
              return { id: f.id, chapter_name: f.chapter_name, chapter_number: f.chapter_number, numberPrefix: f.numberPrefix, display_name: [base, ...previewLines].join("\n"), tree_preview: previewLines };
            });

            setChaptersList(enriched as any[]);
            setFlattenedChapters(enriched.map((e: any) => ({ id: e.id, chapter_name: e.chapter_name, numberPrefix: e.numberPrefix, displayName: `${e.numberPrefix} ${e.chapter_name}` })));
          } else {
            const enriched = flat.map((f) => ({ id: f.id, chapter_name: f.chapter_name, chapter_number: f.chapter_number, numberPrefix: f.numberPrefix }));
            setChaptersList(enriched as any[]);
            setFlattenedChapters(enriched.map((e: any) => ({ id: e.id, chapter_name: e.chapter_name, numberPrefix: e.numberPrefix, displayName: `${e.numberPrefix} ${e.chapter_name}` })));
          }
        } catch (err) {
          console.warn("Failed to fetch chapter tree preview:", err);
          const enriched = flat.map((f) => ({ id: f.id, chapter_name: f.chapter_name, chapter_number: f.chapter_number, numberPrefix: f.numberPrefix }));
          setChaptersList(enriched as any[]);
          setFlattenedChapters(enriched.map((e: any) => ({ id: e.id, chapter_name: e.chapter_name, numberPrefix: e.numberPrefix, displayName: `${e.numberPrefix} ${e.chapter_name}` })));
        }
      } catch (err) {
        console.error("loadChaptersForHierarchy error:", err);
      }
    }
  const addToSet = (set: Set<string>, id: string) => new Set([...set, id]);
  const removeFromSet = (set: Set<string>, id: string) => {
    const s = new Set(set);
    s.delete(id);
    return s;
  };

  // Expand / Collapse all helpers for mapping chapters within a question
  const expandAllChaptersForQuestion = (questionId: string) => {
    setMappingChapterOpen((prev) => {
      const copy = { ...(prev || {}) } as Record<string, Record<string, boolean>>;
      const mr = mappingResults[questionId];
      if (!mr) return copy;
      copy[questionId] = { ...(copy[questionId] || {}) };
      for (const ch of Object.keys(mr.chapter_mappings || {})) copy[questionId][ch] = true;
      return copy;
    });
  };

  const collapseAllChaptersForQuestion = (questionId: string) => {
    setMappingChapterOpen((prev) => {
      const copy = { ...(prev || {}) } as Record<string, Record<string, boolean>>;
      const mr = mappingResults[questionId];
      if (!mr) return copy;
      copy[questionId] = { ...(copy[questionId] || {}) };
      for (const ch of Object.keys(mr.chapter_mappings || {})) copy[questionId][ch] = false;
      return copy;
    });
  };


  /* =========================================================
     TOGGLE SELECTION
  ========================================================== */
  const toggleSelect = (id: string, checked: boolean) =>
    setSelectedIds((prev) => {
      const s = new Set(prev);
      checked ? s.add(id) : s.delete(id);
      return s;
    });

  const toggleSelectAll = (checked: boolean) =>
    checked
      ? setSelectedIds(new Set(questions.map((q) => q.id)))
      : setSelectedIds(new Set());

  // Toggle select all mappings for a given question (mappingChecked)
  const toggleSelectAllMappingsForQuestion = (questionId: string, checked: boolean) => {
    setMappingChecked((prev) => {
      const copy: any = { ...(prev || {}) };
      const mr = mappingResults[questionId];
      if (!mr) return copy;
      copy[questionId] = copy[questionId] || {};
      for (const ch of Object.keys(mr.chapter_mappings || {})) {
        copy[questionId][ch] = copy[questionId][ch] || {};
        const arr = mr.chapter_mappings[ch] || [];
        for (let i = 0; i < arr.length; i++) {
          copy[questionId][ch][i] = Boolean(checked);
        }
      }
      return copy;
    });
  };


  /* =========================================================
     ANALYSE QUESTION
  ========================================================== */
  const handleAnalyseQuestion = async (q: Question) => {
  setPracticeLoadingIds((prev) => new Set([...prev, q.id]));
    if (!q.question_text?.trim()) {
      toast.error("Question text is empty");
      return;
    }

    try {
      setAnalysingIds((prev) => addToSet(prev, q.id));
      // Build an indented chapter listing string from the DB-preserved tree
      const buildListing = (nodes: any[], depth = 0): string[] => {
        const out: string[] = [];
        nodes.forEach((n) => {
          const prefix = n.numberPrefix ?? n.chapter_number ?? "";
          const line = prefix ? `${prefix} ${n.chapter_name}` : n.chapter_name;
          out.push(line);
          if (n.children && n.children.length) out.push(...buildListing(n.children, depth + 1));
        });
        return out;
      };

      const listingLines = buildListing(chaptersTree || []);
      const listingText = listingLines.join("\n");

      // POST to the chapter-mapping endpoint which will ask the AI to find linked chapters
      const res = await fetch("/api/pyp/questions/map-chapters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question_id: q.id, chapter_listing: listingText, model: useCheapModel ? "gpt-4.1-mini" : undefined }),
      });

      const json = await res.json();
      if (!res.ok) {
        console.error("Map-chapters API error:", json);
        toast.error(json.error || "Failed to map chapters");
        return;
      }

      // Expect { linked_chapters: string[] }
      const linked: string[] = Array.isArray(json.linked_chapters) ? json.linked_chapters : [];

      // Display the linked chapters in the analysis preview. Do NOT auto-assign chapters.
      const analysisHeader = linked.length
        ? `Linked chapters:\n${linked.map((l) => `- ${l}`).join("\n")}`
        : "No chapter link found";

      // If we have linked chapters, call the extract-topics-from-chapters endpoint
      if (linked.length > 0) {
        const res2 = await fetch("/api/pyp/questions/extract-topics-from-chapters", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question_id: q.id, linked_chapters: linked, model: useCheapModel ? "gpt-4.1-mini" : undefined }),
        });

        const json2 = await res2.json();
        if (!res2.ok) {
          console.error("extract-topics API error:", json2);
          toast.error(json2.error || "Failed to extract topics from chapters");
          setAnalysisCache((prev) => ({
            ...prev,
            [q.id]: { analysisText: analysisHeader, topicsJson: undefined, isSaved: false },
          }));
          return;
        }

        // json2.chapter_mappings expected
        const mappings = json2.chapter_mappings || {};

        // store structured mapping results for this question (used by Save button)
        setMappingResults((prev) => ({ ...prev, [q.id]: { linked, chapter_mappings: mappings, meta: json2.meta || {} } }));
        // ensure the mapping panel is visible after analysis
        setMappingPanelOpen((prev) => ({ ...(prev || {}), [q.id]: true }));
        // open all chapters by default for this question
        setMappingChapterOpen((prev) => {
          const copy = { ...(prev || {}) };
          copy[q.id] = copy[q.id] || {};
          const maps = mappings || {};
          for (const ch of Object.keys(maps)) copy[q.id][ch] = true;
          return copy;
        });

        const mappedTextLines: string[] = [];
        const mappingsForPractice: any[] = [];
        for (const ch of linked) {
          mappedTextLines.push(`Chapter: ${ch}`);
          const arr = Array.isArray(mappings[ch]) ? mappings[ch] : [];
          if (arr.length === 0) {
            mappedTextLines.push("  No topic/subtopic/concept found (or none applicable)");
          } else {
            arr.forEach((m: any, i: number) => {
              const topic = m.topic ?? "";
              const subtopic = m.subtopic ?? "";
              const concept = m.concept ?? null;
              const snippet = m.snippet ?? "";
              if (!concept) mappedTextLines.push(`  ${i + 1}. Topic: ${topic} | Subtopic: ${subtopic} | Concept: NOT FOUND`);
              else mappedTextLines.push(`  ${i + 1}. Topic: ${topic} | Subtopic: ${subtopic} | Concept: ${concept}`);

              // Collect for practice question generation
              if (concept && snippet) {
                mappingsForPractice.push({ concept, topic, snippet });
              }
            });
          }
        }

        // Call backend to generate new practice questions
        let generatedPracticeQuestions: any[] = [];
        if (mappingsForPractice.length > 0) {
          try {
            const resp = await fetch("/api/pyp/questions/generate-practice-questions", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ mappings: mappingsForPractice }),
            });
            const data = await resp.json();
            if (Array.isArray(data.questions)) {
              generatedPracticeQuestions = data.questions;
            }
          } catch (err) {
            generatedPracticeQuestions = [{ concept: '', topic: '', question: '[Practice question generation failed]' }];
          }
        }

        // Attach generated practice questions to each mapping
        // We'll store them in mappingResults[q.id].chapter_mappings[ch][i].practice_question
        const updatedMappings = { ...mappings };
        let pqIdx = 0;
        for (const ch of linked) {
          const arr = Array.isArray(updatedMappings[ch]) ? updatedMappings[ch] : [];
          for (let i = 0; i < arr.length; i++) {
            if (arr[i].concept && arr[i].snippet && generatedPracticeQuestions[pqIdx]) {
              arr[i].practice_question = generatedPracticeQuestions[pqIdx].question;
              pqIdx++;
            }
          }
        }

        setMappingResults((prev) => ({ ...prev, [q.id]: { linked, chapter_mappings: updatedMappings, meta: json2.meta || {} } }));
        setPracticeLoadingIds((prev) => {
          const next = new Set(prev);
          next.delete(q.id);
          return next;
        });

        const analysisText = [analysisHeader, "", "Extracted mappings:", ...mappedTextLines].join("\n");

        setAnalysisCache((prev) => ({
          ...prev,
          [q.id]: { analysisText, topicsJson: undefined, isSaved: false },
        }));

        toast.success(`Chapter mapping + topic extraction + practice questions generated for Q${q.question_number}`);
      } else {
        setAnalysisCache((prev) => ({
          ...prev,
          [q.id]: { analysisText: analysisHeader, topicsJson: undefined, isSaved: false },
        }));

        toast.success(`Chapter mapping completed for Q${q.question_number}`);
      }
    } catch (err) {
      toast.error("Unexpected error during AI analysis");
    } finally {
      setAnalysingIds((prev) => removeFromSet(prev, q.id));
    }
  };



  /* =========================================================
     SAVE ANALYSIS
  ========================================================== */
  const handleSaveAnalysis = async (q: Question) => {
  const entry = analysisCache[q.id];

  if (!entry?.analysisText) {
    toast.error("No analysis to save");
    return;
  }

  if (!entry.topicsJson) {
    toast.error("Topics were not extracted. Please Analyse first.");
    return;
  }

  const { topics, subtopics, concepts } = entry.topicsJson;

  try {
    setSavingIds((prev) => addToSet(prev, q.id));

    if (!selectedChapterId) {
      toast.error("Please select a chapter before saving mapping");
      return;
    }

    console.log("SAVE ANALYSIS PAYLOAD", {
  question_id: q.id,
  paper_id: paperId,
  subject_id: subjectId || null,
  analysis_text: entry.analysisText,
  topics_json: { topics, subtopics, concepts }
});

console.log("TOPIC INDEX PAYLOAD", {
  question_id: q.id,
  paper_id: paperId,
  subject_id: subjectId || null,
  chapters: [],
  topics,
  subtopics,
  concepts
});


    // 1. SAVE ANALYSIS TEXT + RAW TOPICS_JSON
    await fetch("/api/pyp/analyse/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question_id: q.id,
        paper_id: paperId,
        subject_id: subjectId || null,// optional
        analysis_text: entry.analysisText,
        topics_json: { topics, subtopics, concepts }
      }),
    });

    // 2. SEND TO TOPIC INDEX
    await fetch("/api/pyp/topic-index/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question_id: q.id,
        paper_id: paperId,
        subject_id: subjectId || null,
        chapter_id: selectedChapterId,
        chapter_name: chaptersList.find(c => c.id === selectedChapterId)?.chapter_name ?? null,
        topics,
        subtopics,
        concepts,
        source: "PYP",
        exam_session: "Unknown",
      }),
    });

    // 3. Update UI cache
    setAnalysisCache((prev) => ({
      ...prev,
      [q.id]: {
        ...entry,
        isSaved: true,
      },
    }));

    toast.success("Analysis & Topics saved");
  } catch (err) {
    toast.error("Failed saving analysis or topics");
  } finally {
    setSavingIds((prev) => removeFromSet(prev, q.id));
  }
};





  /* =========================================================
     DELETE ANALYSIS
  ========================================================== */
  const handleDeleteAnalysis = async (q: Question) => {
    try {
      setDeletingIds((prev) => addToSet(prev, q.id));

      const res = await fetch("/api/pyp/delete", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    delete_question_mapping: true, // 👈 REQUIRED
    question_id: q.id,             // 👈 REQUIRED
  }),
});

      const json = await res.json();
      if (!res.ok) toast.error(json.error || "Failed deleting");
      else {
        setAnalysisCache((prev) => {
          const copy = { ...prev };
          delete copy[q.id];
          return copy;
        });
        toast.success(`Deleted analysis for Q${q.question_number}`);
      }
    } finally {
      setDeletingIds((prev) => removeFromSet(prev, q.id));
    }
  };


  /* =========================================================
     EDIT MODAL
  ========================================================== */
  const openEditModal = (q: Question) => {
    setEditQuestionId(q.id);
    setEditText(analysisCache[q.id]?.analysisText ?? "");
    setEditOpen(true);
  };

  const saveEditModal = async () => {
    if (!editQuestionId) return;

    setAnalysisCache((prev) => ({
      ...prev,
      [editQuestionId]: {
        analysisText: editText,
        isSaved: prev[editQuestionId]?.isSaved ?? false,
      },
    }));

    const q = questions.find((x) => x.id === editQuestionId);
    if (q) await handleSaveAnalysis(q);

    setEditOpen(false);
  };


  /* =========================================================
     BULK OPERATIONS
  ========================================================== */
  const runBulkOperation = async (mode: "analyse" | "save" | "delete") => {
    if (selectedIds.size === 0) return toast.error("No questions selected");

    setBulkMode(mode);
    setBulkProgress(0);
    setBulkLog([]);

    const list = questions.filter((q) => selectedIds.has(q.id));

    for (let i = 0; i < list.length; i++) {
      const q = list[i];

      try {
        setBulkLog((prev) => [...prev, `${mode.toUpperCase()} → Q${q.question_number}`]);

        if (mode === "analyse") await handleAnalyseQuestion(q);
        if (mode === "save") await handleSaveAnalysis(q);
        if (mode === "delete") await handleDeleteAnalysis(q);
      } catch (err: any) {
        setBulkLog((prev) => [...prev, `ERROR: ${err.message}`]);
      }

      setBulkProgress(Math.round(((i + 1) / list.length) * 100));
      await new Promise((r) => setTimeout(r, 150));
    }

    setBulkLog((prev) => [...prev, "✔ Bulk operation finished"]);
    setBulkMode(null);
  };


  /* =========================================================
     UI
  ========================================================== */
  const anySelected = selectedIds.size > 0;

  // Recursive renderer for the DB-preserved chapter tree
  function renderTreeNodes(nodes: any[], depth: number) {
    return nodes.map((n: any) => (
      <div key={n.id} style={{ paddingLeft: `${depth * 12}px` }} className="py-1">
        <div
          className={`flex items-center gap-2 cursor-pointer rounded px-1 ${selectedChapterId === n.id ? 'bg-blue-100' : ''}`}
          onClick={() => setSelectedChapterId(n.id)}
        >
          <div className="text-xs text-muted-foreground">{n.numberPrefix ?? n.chapter_number ?? ''}</div>
          <div className="text-sm">{n.numberPrefix ? `${n.numberPrefix} ${n.chapter_name}` : n.chapter_name}</div>
        </div>
        {n.children && n.children.length > 0 && renderTreeNodes(n.children, depth + 1)}
      </div>
    ));
  }

  return (
    <div className="space-y-4">

      {/* Chapters hierarchical view (preserves DB indentation) */}
      <div>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              aria-label={chapterListOpen ? "Collapse chapters list" : "Expand chapters list"}
              title={chapterListOpen ? "Collapse chapters list" : "Expand chapters list"}
              onClick={() => setChapterListOpen((v) => !v)}
              className="w-8 h-8 flex items-center justify-center text-sm border rounded-md bg-muted/10 hover:bg-muted/20"
            >
              {chapterListOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
            <h3 className="font-semibold">Chapters</h3>
          </div>
        </div>
        <div className="border rounded-md p-2 bg-muted/10 mt-2">
          {chapterListOpen ? (
            <ScrollArea className="h-40">
              {chaptersTree.length === 0 ? (
                <div className="text-xs text-muted-foreground p-2">No chapters in this hierarchy</div>
              ) : (
                <div className="text-sm">
                  {/** Render nodes recursively */}
                  {/** eslint-disable-next-line react/no-unstable-nested-components */}
                  {renderTreeNodes(chaptersTree, 0)}
                </div>
              )}
            </ScrollArea>
          ) : (
            <div className="text-xs text-muted-foreground p-2">Chapters collapsed</div>
          )}
        </div>
      </div>

      <h2 className="font-bold text-lg">MapTab — Question Analysis</h2>

      <div className="flex items-center gap-3">
        <label className="text-sm">Use cheaper AI model for mapping</label>
        <input type="checkbox" checked={useCheapModel} onChange={(e) => setUseCheapModel(e.target.checked)} />
      </div>

      {/* Chapter selector removed — MapTab will auto-determine chapter from the hierarchy */}

      {/* Bulk Action Bar */}
      <div className="border rounded-md p-3 bg-muted/40 flex justify-between items-center">

        <div className="flex items-center gap-2">
          <Checkbox
            checked={selectedIds.size === questions.length}
            onCheckedChange={(c) => toggleSelectAll(Boolean(c))}
          />
          <span className="text-xs text-muted-foreground">
            Select All ({questions.length})
          </span>
        </div>

        <div className="flex gap-2">
          <Button size="sm" disabled={!anySelected || !!bulkMode}
            onClick={() => runBulkOperation("analyse")}>
            {bulkMode === "analyse" && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
            Analyse Selected
          </Button>

          <Button size="sm" disabled={!anySelected || !!bulkMode}
            onClick={() => runBulkOperation("save")}>
            {bulkMode === "save" && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
            Save Selected
          </Button>

          <Button size="sm" variant="destructive"
            disabled={!anySelected || !!bulkMode}
            onClick={() => runBulkOperation("delete")}>
            {bulkMode === "delete" && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
            Delete Selected
          </Button>
        </div>
      </div>


      {/* Bulk Log */}
      {bulkMode && (
        <div className="border rounded-md p-3 bg-muted/20">
          <div className="text-xs mb-2">Progress: {bulkProgress}%</div>
          <div className="w-full bg-gray-200 h-2 rounded">
            <div className="bg-blue-600 h-2 rounded" style={{ width: `${bulkProgress}%` }} />
          </div>
          <ScrollArea className="h-28 mt-2 border rounded p-2 bg-white">
            {bulkLog.map((line, i) => (
              <div key={i} className="text-[11px]">
                {line}
              </div>
            ))}
          </ScrollArea>
        </div>
      )}


      {/* Questions List */}
      <ScrollArea className="h-[540px] border rounded-md p-3 bg-white">
        {loadingQuestions ? (
          <div className="flex gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading questions…
          </div>
        ) : (
          <div className="space-y-3">
            {questions.map((q) => {
              const analysis = analysisCache[q.id];
              const saved = analysis?.isSaved;

              return (
                <div key={q.id} className="border rounded-md p-3 shadow-sm">

                  <div className="flex items-start gap-2">
                    <Checkbox
                      checked={selectedIds.has(q.id)}
                      onCheckedChange={(c) => toggleSelect(q.id, Boolean(c))}
                      className="mt-1"
                    />

                    <div className="flex-1 space-y-2">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-1 font-semibold text-sm">
                          Q{q.question_number}
                          {saved && <CheckCircle2 className="h-4 w-4 text-green-600" />}
                        </div>

                        <div className="flex gap-1">

                          {/* Analyse */}
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={analysingIds.has(q.id)}
                            onClick={() => handleAnalyseQuestion(q)}
                          >
                            {saved ? (
                              <CheckCircle2 className="h-3 w-3 mr-1 text-green-600" />
                            ) : analysingIds.has(q.id) ? (
                              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                            ) : (
                              <Wand2 className="h-3 w-3 mr-1" />
                            )}
                            Analyse
                          </Button>

                          {/* View */}
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={!analysis}
                            onClick={() => {
                              setViewText(analysis?.analysisText ?? "");
                              setViewOpen(true);
                            }}
                          >
                            <Eye className="h-3 w-3 mr-1" />
                          
                          </Button>

                          {/* Save */}
                          <Button
  size="sm"
  variant="outline"
  disabled={!analysis || savingIds.has(q.id)}
  onClick={() => handleSaveAnalysis(q)}
>
  {savingIds.has(q.id) ? (
    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
  ) : (
    <CheckCircle2 className={`h-3 w-3 mr-1 ${
      analysis?.isSaved ? "text-green-600" : ""
    }`} />
  )}
  {analysis?.isSaved ? "Saved" : "Save"}
</Button>


                          {/* Edit */}
                          <Button size="sm" variant="outline" onClick={async () => {
                            // Open mapping panel for this question. If mappings aren't present, run analysis to populate them first.
                            if (mappingResults[q.id]) {
                              setMappingPanelOpen((prev) => ({ ...(prev || {}), [q.id]: true }));
                              return;
                            }
                            try {
                              await handleAnalyseQuestion(q);
                              setMappingPanelOpen((prev) => ({ ...(prev || {}), [q.id]: true }));
                            } catch (e) {
                              console.warn("Failed to open mapping panel:", e);
                            }
                          }}>
                            <Pencil className="h-3 w-3 mr-1" />
                          </Button>

                          {/* Delete */}
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={deletingIds.has(q.id)}
                            onClick={() => handleDeleteAnalysis(q)}
                          >
                            {deletingIds.has(q.id) ? (
                              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3 mr-1" />
                            )}
                          
                          </Button>

                          {/* Save Mappings (from chapter tree mapping) */}
                          {mappingResults[q.id] && (
                            <Button
                              size="sm"
                              variant="default"
                              disabled={savingIds.has(q.id)}
                              onClick={async () => {
                                try {
                                  setSavingIds((prev) => addToSet(prev, q.id));

                                  // Build mappings payload including only checked mappings, with node IDs
                                  const mr = mappingResults[q.id];
                                  const out: Record<string, any[]> = {};
                                  for (const ch of Object.keys(mr.chapter_mappings || {})) {
                                    const arr = mr.chapter_mappings[ch] || [];
                                    for (let i = 0; i < arr.length; i++) {
                                      const isChecked = mappingChecked[q.id] && mappingChecked[q.id][ch] && mappingChecked[q.id][ch][i];
                                      if (!isChecked) continue; // skip unchecked

                                      out[ch] = out[ch] || [];
                                      const base = {
                                        topic: arr[i].topic ?? null,
                                        subtopic: arr[i].subtopic ?? null,
                                        concept: arr[i].concept ?? null,
                                        topic_id: arr[i].topic_id ?? null,
                                        subtopic_id: arr[i].subtopic_id ?? null,
                                        concept_id: arr[i].concept_id ?? null,
                                        practice_question: arr[i].practice_question ?? null,
                                      };
                                      // attach node_id if user applied a suggestion (for concept)
                                      const sel = mappingSelections[q.id] && mappingSelections[q.id][ch] && mappingSelections[q.id][ch][i];
                                      if (sel && sel.node_id) base.concept_id = sel.node_id;
                                      out[ch].push(base);
                                    }
                                  }

                                  if (Object.keys(out).length === 0) {
                                    toast.error("No mappings selected to save");
                                    return;
                                  }

                                  const payload = {
                                    question_id: q.id,
                                    paper_id: paperId,
                                    mappings: out,
                                    source: "PYP",
                                    exam_session: "Unknown",
                                  };

                                  const resp = await fetch("/api/pyp/questions/save-mappings", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify(payload),
                                  });

                                  const j = await resp.json();
                                  if (!resp.ok) {
                                    console.error("Save mappings error:", j);
                                    toast.error(j.error || "Failed to save mappings");
                                  } else {
                                    const practiceSaved = Array.isArray(j?.results?.practice_saved)
                                      ? j.results.practice_saved.length
                                      : 0;
                                    toast.success(
                                      practiceSaved > 0
                                        ? `Mappings saved; ${practiceSaved} practice question${practiceSaved === 1 ? "" : "s"} added`
                                        : "Mappings saved"
                                    );
                                    console.log("Save mappings response:", j);
                                    // mark analysis cache saved flag
                                    setAnalysisCache((prev) => ({
                                      ...prev,
                                      [q.id]: {
                                        ...(prev[q.id] || { analysisText: "" }),
                                        isSaved: true,
                                      },
                                    }));
                                    // Persist a lightweight analysis row so saved state survives reloads
                                    try {
                                      await fetch("/api/pyp/analyse/save", {
                                        method: "POST",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                          question_id: q.id,
                                          paper_id: paperId,
                                          subject_id: subjectId || null,
                                          analysis_text: (analysisCache[q.id]?.analysisText) || "Mappings saved",
                                          topics_json: (analysisCache[q.id]?.topicsJson) || null,
                                        }),
                                      });
                                    } catch (e) {
                                      console.warn("Failed to persist analysis row after saving mappings:", e);
                                    }
                                    // show modal with detailed results
                                    setSaveResults(j);
                                    setSaveResultsOpen(true);
                                  }
                                } catch (err) {
                                  toast.error("Failed to save mappings");
                                } finally {
                                  setSavingIds((prev) => removeFromSet(prev, q.id));
                                }
                              }}
                            >
                              Save Mappings
                            </Button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground">{q.question_text}</p>

                      {analysis?.analysisText && (
                        <>
                          <div className="border rounded bg-muted/10 p-2">
                            <div className="flex justify-between text-[11px] text-muted-foreground">
                              <span>Analysis preview:</span>
                              {saved && (
                                <span className="flex items-center gap-1 text-green-600">
                                  <CheckCircle2 className="h-3 w-3" /> Saved
                                </span>
                              )}
                            </div>

                            <div className="text-[11px] mt-1 line-clamp-3 whitespace-pre-line">
                              {analysis.analysisText}
                            </div>
                          </div>

                          {/* Practice Questions Section */}
                          {analysis?.analysisText && analysis.analysisText.includes('Auto-Generated Practice Questions:') ? (
                            <div className="border rounded bg-blue-50 p-2 mt-2">
                              <div className="font-semibold text-blue-900 mb-1">Practice Questions</div>
                              <div className="text-[12px] whitespace-pre-line text-blue-900">
                                {(() => {
                                  // Extract and render only the practice questions section
                                  const lines = analysis?.analysisText?.split('Auto-Generated Practice Questions:') ?? [];
                                  if (lines.length > 1) {
                                    return lines[1].trim();
                                  }
                                  return null;
                                })()}
                              </div>
                            </div>
                          ) : null}
                        </>
                      )}

                      {/* Mappings panel (suggestions & selection) */}
                      {mappingResults[q.id] && (mappingPanelOpen[q.id] ?? true) && (
                        <div className="mt-2 border rounded p-2 bg-muted/5">
                          <div className="flex justify-between items-center">
                              <div className="flex items-center gap-3">
                                <div className="font-semibold text-sm">Chapter Mappings</div>
                                {/* Select all mappings for this question */}
                                <div className="flex items-center text-xs text-muted-foreground">
                                  <Checkbox
                                    checked={(() => {
                                      // compute if all mappings for this question are checked
                                      const mr = mappingResults[q.id];
                                      if (!mr) return false;
                                      let total = 0;
                                      let checked = 0;
                                      for (const ch of Object.keys(mr.chapter_mappings || {})) {
                                        const arr = mr.chapter_mappings[ch] || [];
                                        total += arr.length;
                                        for (let i = 0; i < arr.length; i++) {
                                          if (mappingChecked[q.id] && mappingChecked[q.id][ch] && mappingChecked[q.id][ch][i]) checked++;
                                        }
                                      }
                                      return total > 0 && checked === total;
                                    })()}
                                    onCheckedChange={(c) => toggleSelectAllMappingsForQuestion(q.id, Boolean(c))}
                                  />
                                  <span className="ml-1">Select All Mappings</span>
                                </div>
                                <div className="ml-auto flex items-center gap-2">
                                  <Button size="sm" variant="ghost" onClick={() => expandAllChaptersForQuestion(q.id)}>
                                    Expand all
                                  </Button>
                                  <Button size="sm" variant="ghost" onClick={() => collapseAllChaptersForQuestion(q.id)}>
                                    Collapse all
                                  </Button>
                                  <Button size="sm" variant="outline" onClick={() => setMappingPanelOpen((prev) => ({ ...(prev || {}), [q.id]: false }))}>
                                    Close
                                  </Button>
                                </div>
                              </div>
                              <div className="text-xs text-muted-foreground">Review AI mappings and select suggestions</div>
                            </div>

                          <div className="mt-2 space-y-3">
                            {/* Render mappings using actual chapter tree structure */}
                            {(mappingResults[q.id].linked || []).map((ch: string) => {
                              const maps = mappingResults[q.id].chapter_mappings?.[ch] || [];
                              const metaForCh = (mappingResults[q.id].meta || {})[ch] || null;
                              const nodes: any[] = (metaForCh && metaForCh.nodes) || [];
                              const chapterOpen = mappingChapterOpen[q.id]?.[ch] ?? true;
                              // Find topic/subtopic/concept structure from nodes
                              const topicNode = nodes.find((n: any) => n.node_type === "topic");
                              const subtopicNode = nodes.find((n: any) => n.node_type === "subtopic");
                              return (
                                <div key={ch} className="border rounded p-2 bg-white">
                                  <div className="flex justify-between items-center">
                                    <div className="flex items-center gap-3">
                                      <button
                                        aria-label={chapterOpen ? "Collapse chapter" : "Expand chapter"}
                                        title={chapterOpen ? "Collapse chapter" : "Expand chapter"}
                                        onClick={() => {
                                          setMappingChapterOpen((prev) => {
                                            const copy = { ...(prev || {}) } as Record<string, Record<string, boolean>>;
                                            copy[q.id] = { ...(copy[q.id] || {}) };
                                            const prevVal = copy[q.id][ch];
                                            const nextVal = !(prevVal ?? true);
                                            copy[q.id][ch] = nextVal;
                                            console.debug('[MapTab] toggle chapterOpen', { questionId: q.id, chapter: ch, prevVal, nextVal });
                                            return copy;
                                          });
                                        }}
                                        className="w-7 h-7 flex items-center justify-center text-sm border rounded-md bg-muted/10 hover:bg-muted/20"
                                      >
                                        {chapterOpen ? "▾" : "▸"}
                                      </button>
                                      <div className="font-medium">{ch}</div>
                                    </div>
                                    <div className="text-xs text-muted-foreground">{nodes.length} nodes</div>
                                  </div>

                                  {chapterOpen && (
                                    <div className="mt-2 space-y-2">
                                      {maps.length === 0 && (
                                        <div className="text-sm text-muted-foreground">No mappings returned by AI for this chapter.</div>
                                      )}

                                      {maps.map((m: any, idx: number) => {
                                        const concept = m.concept ?? null;
                                        const snippet = m.snippet ?? null;
                                        const exactMatch = nodes.find((n: any) => normalizeText(n.title) === normalizeText(concept));
                                        const suggestions = nodes
                                          .map((n: any) => ({ id: n.id, title: n.title, score: similarity(concept || "", n.title) }))
                                          .sort((a: any, b: any) => b.score - a.score)
                                          .slice(0, 6);
                                        // Display only topic/concept/subtopic if present in tree
                                        return (
                                          <div key={idx} className="p-2 border rounded">
                                            <div className="flex items-center justify-between">
                                              <div>
                                                <div className="text-sm font-medium">{`Mapping ${idx + 1}`}</div>
                                                <div className="text-xs text-muted-foreground">
                                                  {(() => {
                                                    // Find the full hierarchy for the mapped concept
                                                    if (!exactMatch) return 'Concept: NOT FOUND';
                                                    // Traverse up the tree to find parent topic/subtopic
                                                    let topic = '';
                                                    let subtopic = '';
                                                    let node = exactMatch;
                                                    // Find parent subtopic
                                                    if (node.parent_id) {
                                                      const parent = nodes.find(n => n.id === node.parent_id);
                                                      if (parent && parent.node_type === 'subtopic') {
                                                        subtopic = parent.title;
                                                        node = parent;
                                                      }
                                                    }
                                                    // Find parent topic
                                                    if (node.parent_id) {
                                                      const parent = nodes.find(n => n.id === node.parent_id);
                                                      if (parent && parent.node_type === 'topic') {
                                                        topic = parent.title;
                                                      }
                                                    }
                                                    return [
                                                      topic ? `Topic: ${topic}` : '',
                                                      subtopic ? `Subtopic: ${subtopic}` : '',
                                                      `Concept: ${exactMatch.title}`
                                                    ].filter(Boolean).join(' | ');
                                                  })()}
                                                </div>
                                              </div>
                                              <div className="text-right text-xs flex items-center gap-2">
                                                <input
                                                  type="checkbox"
                                                  checked={!!(mappingChecked[q.id] && mappingChecked[q.id][ch] && mappingChecked[q.id][ch][idx])}
                                                  onChange={(e) => {
                                                    setMappingChecked((prev) => {
                                                      const copy = { ...prev };
                                                      copy[q.id] = copy[q.id] || {};
                                                      copy[q.id][ch] = copy[q.id][ch] || {};
                                                      copy[q.id][ch][idx] = Boolean(e.target.checked);
                                                      return copy;
                                                    });
                                                  }}
                                                />
                                                <div>
                                                  {concept ? (
                                                    exactMatch ? (
                                                      <span className="text-green-600">Matched: {exactMatch.title}</span>
                                                    ) : (
                                                      <span className="text-yellow-600">Concept not exact match</span>
                                                    )
                                                  ) : (
                                                    <span className="text-red-600">Concept: NOT FOUND</span>
                                                  )}
                                                </div>
                                              </div>
                                            </div>

                                            {snippet && (
                                              <div className="mt-2 p-2 rounded bg-muted/10 border text-xs">
                                                <span className="font-semibold">Relevant Snippet:</span>
                                                <pre className="whitespace-pre-wrap mt-1">{snippet}</pre>
                                              </div>
                                            )}

                                            {/* Practice Question for this mapping */}
                                            {practiceLoadingIds.has(q.id) ? (
                                              <div className="mt-2 p-2 rounded bg-blue-100 border text-xs flex items-center gap-2">
                                                <Loader2 className="h-4 w-4 animate-spin text-blue-900" />
                                                <span className="text-blue-900">Generating practice question…</span>
                                              </div>
                                            ) : m.practice_question ? (
                                              <div className="mt-2 p-2 rounded bg-blue-50 border text-xs">
                                                <span className="font-semibold text-blue-900">Practice Question:</span>
                                                <pre className="whitespace-pre-wrap mt-1 text-blue-900">{m.practice_question}</pre>
                                              </div>
                                            ) : null}

                                            <div className="mt-2">
                                              <div className="text-xs mb-1">Concept (editable):</div>
                                              <div className="flex gap-2">
                                                <input
                                                  className="flex-1 border rounded px-2 py-1 text-sm"
                                                  value={m.concept ?? ''}
                                                  onChange={(e) => {
                                                    const val = e.target.value;
                                                    setMappingResults((prev) => {
                                                      const copy = { ...prev } as any;
                                                      copy[q.id].chapter_mappings[ch][idx].concept = val;
                                                      return copy;
                                                    });
                                                  }}
                                                />
                                                <Button size="sm" onClick={() => applySuggestionToMapping(q.id, ch, idx, suggestions[0] || { id: '', title: '' })}>
                                                  Apply Top Suggestion
                                                </Button>
                                                <Button size="sm" variant="destructive" onClick={async () => {
                                                  try {
                                                    const res = await fetch("/api/pyp/delete", {
                                                      method: "POST",
                                                      headers: { "Content-Type": "application/json" },
                                                      body: JSON.stringify({
                                                        question_id: q.id,
                                                        delete_question_mapping: true
                                                      })
                                                    });
                                                    const json = await res.json();
                                                    if (!res.ok || !json.success) {
                                                      toast.error(json.error || "Failed to delete mapping from DB");
                                                      return;
                                                    }
                                                    removeMapping(q.id, ch, idx);
                                                    // Also remove analysis cache for this question so it disappears from analysis view
                                                    setAnalysisCache((prev) => {
                                                      const copy = { ...prev };
                                                      delete copy[q.id];
                                                      return copy;
                                                    });
                                                  } catch (err) {
                                                    toast.error("Failed to delete mapping from DB");
                                                  }
                                                }}>
                                                  <Trash2 className="h-3 w-3 mr-1" />
                                                  Delete
                                                </Button>
                                              </div>
                                            </div>

                                            <div className="mt-2">
                                              <div className="text-xs font-medium">Suggestions</div>
                                              <div className="flex flex-wrap gap-2 mt-1">
                                                {suggestions.map((s: any, si: number) => (
                                                  <button
                                                    key={si}
                                                    className="text-xs px-2 py-1 border rounded bg-muted/20"
                                                    onClick={() => applySuggestionToMapping(q.id, ch, idx, { id: s.id, title: s.title })}
                                                  >
                                                    {s.title} {s.score ? `(${Math.round(s.score * 100)}%)` : ''}
                                                  </button>
                                                ))}
                                              </div>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              );
            })}
          </div>
        )}
      </ScrollArea>


      {/* EDIT MODAL */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Analysis</DialogTitle>
          </DialogHeader>

          <Textarea
            className="min-h-[250px]"
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
          />

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveEditModal}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>


      {/* VIEW MODAL */}
      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Analysis</DialogTitle>
          </DialogHeader>

          <ScrollArea className="max-h-[70vh] border rounded p-3 bg-muted/20">
            <pre className="whitespace-pre-wrap text-sm">{viewText}</pre>
          </ScrollArea>

          <DialogFooter>
            <Button onClick={() => setViewOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Save Results Modal */}
      <Dialog open={saveResultsOpen} onOpenChange={setSaveResultsOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Save Results</DialogTitle>
          </DialogHeader>

          <div className="mt-2">
            {saveResults ? (
              <div className="text-sm">
                <div>Saved: {(saveResults.results?.saved || []).length}</div>
                <div>Skipped: {(saveResults.results?.skipped || []).length}</div>
                <pre className="mt-2 whitespace-pre-wrap text-xs bg-muted/10 p-2 rounded">{JSON.stringify(saveResults, null, 2)}</pre>
              </div>
            ) : (
              <div className="text-sm text-muted-foreground">No results</div>
            )}
          </div>

          <DialogFooter>
            <Button onClick={() => setSaveResultsOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}
