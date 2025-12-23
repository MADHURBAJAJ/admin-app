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
};

export default function MapTab({ paperId, subjectId }: MapTabProps) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  const [analysisCache, setAnalysisCache] = useState<
    Record<string, AnalysisCache | undefined>
  >({});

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
      }

      cache[row.question_id] = {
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
  const addToSet = (set: Set<string>, id: string) => new Set([...set, id]);
  const removeFromSet = (set: Set<string>, id: string) => {
    const s = new Set(set);
    s.delete(id);
    return s;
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


  /* =========================================================
     ANALYSE QUESTION
  ========================================================== */
  const handleAnalyseQuestion = async (q: Question) => {
  if (!q.question_text?.trim()) {
    toast.error("Question text is empty");
    return;
  }

  try {
    setAnalysingIds((prev) => addToSet(prev, q.id));

    // STEP 1: RUN ANALYSIS API
    const res = await fetch("/api/pyp/analyse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: q.question_text }),
    });

    const analyseJson = await res.json();
    if (!res.ok) {
      toast.error(analyseJson.error || "AI analysis failed");
      return;
    }

    const analysisText = analyseJson.analysis_text || analyseJson.analysis || "";
    if (!analysisText) {
      toast.error("AI returned empty analysis");
      return;
    }

    // STEP 2: AUTO RUN EXTRACT TOPICS API
    const res2 = await fetch("/api/pyp/extract-topics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ analysis_text: analysisText }),
    });

    const topicsJson = await res2.json();
    if (!res2.ok) {
      toast.error("Failed to extract topics");
      return;
    }

    // STEP 3: STORE ANALYSIS + TOPICS LOCALLY
    setAnalysisCache((prev) => ({
      ...prev,
      [q.id]: {
        analysisText,
        topicsJson,
        isSaved: false,
      },
    }));

    toast.success(`Analysis + Topics extracted for Q${q.question_number}`);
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
        chapters: [],            // AI no longer gives chapters → send empty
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

  return (
    <div className="space-y-4">

      <h2 className="font-bold text-lg">MapTab — Question Analysis</h2>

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
                          <Button size="sm" variant="outline" onClick={() => openEditModal(q)}>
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
                        </div>
                      </div>

                      <p className="text-xs text-muted-foreground">{q.question_text}</p>

                      {analysis?.analysisText && (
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

    </div>
  );
}
