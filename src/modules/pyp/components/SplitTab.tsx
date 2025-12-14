"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Loader2, Pencil, ChevronDown, Wand2 } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { toast } from "sonner";

type QuestionSubpart = {
  label: string;
  text: string;
  marks: number | null;
};

type Question = {
  id?: string;
  question_number: string;
  question_order: number;
  question_text: string;
  marks: number | null;
  section: string | null;
  difficulty_level: string | null;
  subparts: QuestionSubpart[];
};

type SplitTabProps = {
  paperId: string;
  initialRawText?: string;
};

export default function SplitTab({ paperId, initialRawText }: SplitTabProps) {
  const [rawText, setRawText] = useState(initialRawText || "");
  const [loading, setLoading] = useState(false); // for split API
  const [loadingPaper, setLoadingPaper] = useState(false); // for loading OCR
  const [loadingQuestions, setLoadingQuestions] = useState(false); // for loading existing questions
  const [saving, setSaving] = useState(false); // for saving to DB

  const [questions, setQuestions] = useState<Question[]>([]);
  const [editModal, setEditModal] = useState(false);
  const [editableQuestion, setEditableQuestion] = useState<Question | null>(
    null
  );
  const [openQuestionOrder, setOpenQuestionOrder] = useState<number | null>(
    null
  );

  // ---------------------------------------------------------
  // LOAD OCR TEXT FROM pyp_papers WHEN paperId CHANGES
  // ---------------------------------------------------------
  useEffect(() => {
    const fetchPaper = async () => {
      if (!paperId) return;

      // If initialRawText already provided, don't override it
      if (initialRawText && initialRawText.trim().length > 0) return;

      try {
        setLoadingPaper(true);

        const { data, error } = await supabase
          .from("pyp_papers")
          .select("raw_text")
          .eq("id", paperId)
          .single();

        if (error) {
          console.error("Failed to load OCR text:", error.message);
          toast.error("Failed to load OCR text for this paper");
          return;
        }

        if (data?.raw_text) {
          setRawText(data.raw_text);
        } else {
          setRawText("");
        }
      } catch (err) {
        console.error("Unexpected error loading paper:", err);
        toast.error("Error while loading paper OCR text");
      } finally {
        setLoadingPaper(false);
      }
    };

    fetchPaper();
  }, [paperId, initialRawText]);

  // ---------------------------------------------------------
  // LOAD EXISTING QUESTIONS FROM pyp_questions (IF ANY)
  // ---------------------------------------------------------
  useEffect(() => {
    const fetchExistingQuestions = async () => {
      if (!paperId) return;

      try {
        setLoadingQuestions(true);

        const { data, error } = await supabase
          .from("pyp_questions")
          .select(
            "id, question_number, question_order, question_text, marks, section, difficulty_level, subparts"
          )
          .eq("pyp_paper_id", paperId)
          .order("question_order", { ascending: true });

        if (error) {
          console.error("Failed to load existing questions:", error.message);
          return;
        }

        if (data && data.length > 0) {
          const mapped: Question[] = data.map((row: any) => ({
            id: row.id,
            question_number: row.question_number,
            question_order: row.question_order,
            question_text: row.question_text,
            marks: row.marks,
            section: row.section,
            difficulty_level: row.difficulty_level,
            subparts: Array.isArray(row.subparts) ? row.subparts : [],
          }));

          setQuestions(mapped);
          toast.success(`Loaded ${mapped.length} existing questions`);
        } else {
          setQuestions([]);
        }
      } catch (err) {
        console.error("Unexpected error loading questions:", err);
      } finally {
        setLoadingQuestions(false);
      }
    };

    fetchExistingQuestions();
  }, [paperId]);

  // ---------------------------------------------------------
  // AUTO SPLIT API CALL
  // ---------------------------------------------------------
  const handleSplit = async () => {
  if (!rawText.trim()) {
    toast.error("Please paste OCR text first");
    return;
  }

  setLoading(true);

  try {
    const res = await fetch("/api/pyp/split", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paper_id: paperId,
        raw_text: rawText,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      toast.error(data.error || "Split failed");
      setLoading(false);
      return;
    }

    // -----------------------------------------
    // 🔥 FLATTEN SUBPARTS INTO INDIVIDUAL QUESTIONS
    // -----------------------------------------
    const flattened: Question[] = [];

    (data.questions || []).forEach((q: any, idx: number) => {
      // If no subparts → treat as a main question
      if (!q.subparts || q.subparts.length === 0) {
        flattened.push({
          id: q.id,
          question_number: q.question_number,
          question_order: flattened.length + 1,
          question_text: q.question_text,
          marks: q.marks ?? null,
          section: q.section ?? null,
          difficulty_level: q.difficulty_level ?? null,
          subparts: [],
        });
      } else {
        // For each subpart, create a SEPARATE question
        q.subparts.forEach((sp: any) => {
          flattened.push({
            id: crypto.randomUUID(),
            question_number: `${q.question_number}${sp.label}`, // e.g., "1a"
            question_order: flattened.length + 1,
            question_text: sp.text,
            marks: sp.marks ?? null,
            section: q.section ?? null,
            difficulty_level: q.difficulty_level ?? null,
            subparts: [], // NO nested subparts anymore
          });
        });
      }
    });

    // Update UI
    setQuestions(flattened);
    toast.success(`Extracted ${flattened.length} questions`);
  } catch (err) {
    console.error(err);
    toast.error("Unexpected error occurred while splitting");
  }

  setLoading(false);
};


  // ---------------------------------------------------------
  // SAVE ALL QUESTIONS TO SUPABASE
  // ---------------------------------------------------------
  const handleSaveToDatabase = async () => {
  if (!paperId) {
    toast.error("Missing paper id");
    return;
  }
  if (questions.length === 0) {
    toast.error("No questions to save");
    return;
  }

  setSaving(true);

  try {
    const res = await fetch("/api/pyp/split/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paper_id: paperId,
        questions, // already flattened
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      toast.error(data.error || "Save failed");
      setSaving(false);
      return;
    }

    toast.success(`Saved ${data.total} questions successfully!`);
  } catch (err) {
    console.error(err);
    toast.error("Unexpected error during save");
  }

  setSaving(false);
};



  // ---------------------------------------------------------
  // OPEN EDIT MODAL
  // ---------------------------------------------------------
  const openEdit = (q: Question) => {
    setEditableQuestion(q);
    setEditModal(true);
  };

  // ---------------------------------------------------------
  // SAVE EDITS LOCALLY
  // ---------------------------------------------------------
  const saveEdits = () => {
    if (!editableQuestion) return;

    setQuestions((prev) =>
      prev.map((q) =>
        q.question_order === editableQuestion.question_order
          ? editableQuestion
          : q
      )
    );

    toast.success("Edits applied locally");
    setEditModal(false);
  };

  // ---------------------------------------------------------
  // AI IMPROVE STUBS (READY TO HOOK TO API)
  // ---------------------------------------------------------
  const handleAIImproveQuestion = async () => {
    if (!editableQuestion) return;
    toast.info("AI Improve Question: hook this to an /api endpoint later.");
    const res = await fetch("/api/pyp/split/improve", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    mode: "question",
    text: editableQuestion.question_text,
  }),
});

const data = await res.json();
editableQuestion.question_text = data.improved_text;
setEditableQuestion({ ...editableQuestion });

  };

  const handleAIImproveSubpart = async (index: number) => {
    if (!editableQuestion) return;
    toast.info("AI Improve Subpart: hook this to an /api endpoint later.");
    const res = await fetch("/api/pyp/split/improve", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    mode: "subpart",
    text: editableQuestion.subparts[index].text,
  }),
});

const data = await res.json();
editableQuestion.subparts[index].text = data.improved_text;
setEditableQuestion({ ...editableQuestion });

  };

  // ---------------------------------------------------------
  // UI
  // ---------------------------------------------------------
  return (
    <div className="space-y-4">
      {/* RAW TEXT INPUT */}
      <div>
        <Label>Extracted OCR Text</Label>
        <Textarea
          className="min-h-[250px] mt-2"
          value={rawText}
          onChange={(e) => setRawText(e.target.value)}
          placeholder={
            loadingPaper
              ? "Loading OCR text for this paper..."
              : "Paste or edit the extracted OCR text..."
          }
        />
        {loadingPaper && (
          <p className="mt-1 text-xs text-muted-foreground">
            Loading OCR text from database...
          </p>
        )}
      </div>

      {/* ACTIONS */}
      <div className="flex items-center gap-3">
        <Button onClick={handleSplit} disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Auto Split Questions
        </Button>

        {questions.length > 0 && (
          <Button
            variant="outline"
            onClick={handleSaveToDatabase}
            disabled={saving}
          >
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save All to Database
          </Button>
        )}
      </div>

      {/* QUESTIONS DROPDOWN LIST */}
      {(questions.length > 0 || loadingQuestions) && (
        <ScrollArea className="h-[480px] border rounded-md mt-4 p-4 bg-white">
          {loadingQuestions && questions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Loading existing questions...
            </p>
          ) : (
            <div className="space-y-2">
              {questions.map((q) => {
                const isOpen = openQuestionOrder === q.question_order;
                return (
                  <div
                    key={q.question_order}
                    className="border rounded-lg overflow-hidden shadow-sm"
                  >
                    {/* HEADER (CLICK TO TOGGLE) */}
                    <button
                      type="button"
                      className="w-full flex items-center justify-between px-3 py-2 bg-muted/60 hover:bg-muted transition"
                      onClick={() =>
                        setOpenQuestionOrder(
                          isOpen ? null : q.question_order
                        )
                      }
                    >
                      <div className="text-left">
                        <div className="font-semibold">
                          Q{q.question_number}{" "}
                          {q.marks != null && (
                            <span className="text-xs text-muted-foreground">
                              · {q.marks} marks
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground line-clamp-1">
                          {q.question_text}
                        </div>
                      </div>

                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>

                    {/* BODY (EXPANDED) */}
                    {isOpen && (
                      <div className="px-4 py-3 text-sm space-y-2 bg-white">
                        <div>
                          <Label className="text-xs text-muted-foreground">
                            Full Question
                          </Label>
                          <p className="mt-1 whitespace-pre-line leading-relaxed">
                            {q.question_text}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground mt-1">
                          <span>
                            Marks:{" "}
                            <span className="font-medium">
                              {q.marks ?? "-"}
                            </span>
                          </span>
                          <span>
                            Section:{" "}
                            <span className="font-medium">
                              {q.section ?? "-"}
                            </span>
                          </span>
                          <span>
                            Difficulty:{" "}
                            <span className="font-medium">
                              {q.difficulty_level ?? "-"}
                            </span>
                          </span>
                        </div>

                        <div>
                          <Label className="text-xs text-muted-foreground">
                            Subparts
                          </Label>
                          {q.subparts.length > 0 ? (
                            <ul className="mt-1 space-y-1">
                              {q.subparts.map((s, idx) => (
                                <li key={idx} className="text-sm">
                                  <span className="font-semibold">
                                    {s.label})
                                  </span>{" "}
                                  {s.text}{" "}
                                  {s.marks != null && (
                                    <span className="text-xs text-muted-foreground">
                                      ({s.marks} marks)
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1 text-xs text-muted-foreground">
                              No subparts.
                            </p>
                          )}
                        </div>

                        <div className="pt-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openEdit(q)}
                          >
                            <Pencil className="w-4 h-4 mr-2" />
                            Edit
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </ScrollArea>
      )}

      {/* EDIT MODAL */}
      <Dialog open={editModal} onOpenChange={setEditModal}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Question</DialogTitle>
          </DialogHeader>

          {editableQuestion && (
            <ScrollArea className="max-h-[60vh] pr-2">
              <div className="space-y-4 py-2">
                {/* QUESTION TEXT + AI IMPROVE */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Question Text</Label>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={handleAIImproveQuestion}
                    >
                      <Wand2 className="w-3 h-3 mr-1" />
                      AI Improve
                    </Button>
                  </div>
                  <Textarea
                    className="min-h-[150px]"
                    value={editableQuestion.question_text}
                    onChange={(e) =>
                      setEditableQuestion({
                        ...editableQuestion,
                        question_text: e.target.value,
                      })
                    }
                  />
                </div>

                {/* MARKS */}
                <div className="flex flex-col">
                  <Label>Marks</Label>
                  <input
                    type="number"
                    className="border p-2 rounded-md w-24"
                    value={editableQuestion.marks ?? ""}
                    onChange={(e) =>
                      setEditableQuestion({
                        ...editableQuestion,
                        marks: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                  />
                </div>

                {/* SUBPARTS */}
                <div className="space-y-2">
                  <Label>Subparts</Label>
                  <div className="space-y-3 mt-2">
                    {editableQuestion.subparts.map((s, i) => (
                      <div key={i} className="border p-2 rounded-md space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="font-medium">
                            {s.label})
                          </Label>
                          <Button
                            size="sm"
                            variant="outline"
                            type="button"
                            onClick={() => handleAIImproveSubpart(i)}
                          >
                            <Wand2 className="w-3 h-3 mr-1" />
                            AI Improve
                          </Button>
                        </div>

                        <Textarea
                          className="min-h-20"
                          value={s.text}
                          onChange={(e) => {
                            const updated = [...editableQuestion.subparts];
                            updated[i].text = e.target.value;
                            setEditableQuestion({
                              ...editableQuestion,
                              subparts: updated,
                            });
                          }}
                        />

                        <div className="mt-2 flex items-center gap-2">
                          <Label className="text-xs">Marks</Label>

                          <input
                            type="number"
                            className="border p-1 rounded-md w-20"
                            value={s.marks ?? ""}
                            onChange={(e) => {
                              const updated = [...editableQuestion.subparts];
                              updated[i].marks = e.target.value
                                ? Number(e.target.value)
                                : null;
                              setEditableQuestion({
                                ...editableQuestion,
                                subparts: updated,
                              });
                            }}
                          />
                        </div>
                      </div>
                    ))}

                    {/* ADD SUBPART */}
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      onClick={() => {
                        const newLabel = String.fromCharCode(
                          97 + editableQuestion.subparts.length
                        ); // a, b, c, ...
                        setEditableQuestion({
                          ...editableQuestion,
                          subparts: [
                            ...editableQuestion.subparts,
                            { label: newLabel, text: "", marks: null },
                          ],
                        });
                      }}
                    >
                      Add Subpart
                    </Button>
                  </div>
                </div>
              </div>
            </ScrollArea>
          )}

          <DialogFooter>
            <Button onClick={saveEdits}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
