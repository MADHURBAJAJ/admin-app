"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Label } from "@/components/ui/label";
import { Loader2, Save, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { toast } from "sonner";

// Safe JSON parser for fetch responses — logs HTML responses to help debug Unexpected token '<'
async function parseJsonSafe(res: Response) {
  const text = await res.text();
  const contentType = res.headers.get("content-type") || "";

  // If server replied with JSON content-type, try parsing directly
  if (contentType.includes("application/json")) {
    try {
      return JSON.parse(text);
    } catch (err) {
      console.error("Failed to parse JSON response despite content-type; body:", text);
      throw err;
    }
  }

  // Not JSON — log body for debugging and throw a helpful error
  console.error("Non-JSON response received (status=" + res.status + "):\n", text);
  throw new SyntaxError(`Expected JSON but received content-type='${contentType}' status=${res.status}`);
}

type SavedQuestion = {
  id: string;
  question_number: string | null;
  question_order: number | null;
  raw_chunk: string | null;
  question_text: string;
  line_range: string | null; // Supabase returns range as string
  marks: number | null;
  section: string | null;
  difficulty_level: string | null;
};

type SplitTabProps = {
  paperId: string; // pyp_papers.id
};

type LastSavedInfo = {
  id: string;
  question_number?: string;
  line_range?: string;
  question_order?: number | null;
};

function previewTwoLines(text: string) {
  const lines = (text || "").split("\n").filter((x) => x.trim().length > 0);
  return lines.slice(0, 2).join(" ").slice(0, 140);
}

export default function SplitTabManual({ paperId }: SplitTabProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [reconstructedText, setReconstructedText] = useState<string>("");

  const [saved, setSaved] = useState<SavedQuestion[]>([]);

  // Range selection (1-based for UI)
  const [startLine, setStartLine] = useState<number | null>(null);
  const [endLine, setEndLine] = useState<number | null>(null);

  const [questionNumber, setQuestionNumber] = useState<string>("");
  const [marks, setMarks] = useState<string>("");

  const [openQuestionId, setOpenQuestionId] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<LastSavedInfo | null>(null);
  const [savedCollapsed, setSavedCollapsed] = useState(false);
  const savedRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [highlightId, setHighlightId] = useState<string | null>(null);

  // strict-mode safe fetch
  const reqId = useRef(0);

  const lines = useMemo(() => reconstructedText.split("\n"), [reconstructedText]);
  const maxLine = lines.length;

  const normalizedRange = useMemo(() => {
    if (!startLine || !endLine) return null;
    const a = Math.min(startLine, endLine);
    const b = Math.max(startLine, endLine);
    return { from: a, to: b };
  }, [startLine, endLine]);

  const selectedText = useMemo(() => {
    if (!normalizedRange) return "";
    const { from, to } = normalizedRange;
    return lines.slice(from - 1, to).join("\n");
  }, [normalizedRange, lines]);

  const copySelection = async () => {
    if (!normalizedRange || !selectedText) {
      toast.error("No selection to copy");
      return;
    }
    const { from, to } = normalizedRange;
    const payload = selectedText;
    try {
      await navigator.clipboard.writeText(payload);
      toast.success(`Copied selection (${from}–${to})`);
    } catch (e) {
      console.error("Failed to copy selection:", e);
      toast.error("Copy failed");
    }
  };

  // (Removed auto question-number detection per request)

  // ---------------------------------------------------------
  // LOAD PAPER: reconstructed_text + pdf url
  // ---------------------------------------------------------
  useEffect(() => {
    const run = async () => {
      const current = ++reqId.current;
      setLoading(true);

      try {
        const { data, error } = await supabase
          .from("pyp_papers")
          .select("id, storage_path, reconstructed_text, reconstructed_status")
          .eq("id", paperId)
          .single();

        if (current !== reqId.current) return;

        if (error) {
          toast.error("Failed to load paper");
          console.error(error);
          return;
        }

        const publicPdf =
          data?.storage_path
            ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/pyp-raw-pdfs/${data.storage_path}`
            : null;

        setPdfUrl(publicPdf);
        setReconstructedText(data?.reconstructed_text ?? "");

        if (!data?.reconstructed_text || (data.reconstructed_text ?? "").length < 20) {
          toast.error("No reconstructed text found. Run reconstruction first.");
        }
      } finally {
        setLoading(false);
      }
    };

    if (paperId) run();
  }, [paperId]);

  // ---------------------------------------------------------
  // LOAD SAVED QUESTIONS
  // ---------------------------------------------------------
  const loadSaved = async () => {
    const { data, error } = await supabase
      .from("pyp_questions")
      .select("id, question_number, question_order, raw_chunk, question_text, line_range, marks, section, difficulty_level")
      .eq("pyp_paper_id", paperId)
      .order("question_order", { ascending: true });

    if (error) {
      console.error(error);
      toast.error("Failed to load saved questions");
      return;
    }
    setSaved((data as any) || []);
  };

  useEffect(() => {
    if (!paperId) return;
    loadSaved();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paperId]);

  // ---------------------------------------------------------
  // OFFSET-SAFE SELECTION (click / shift-click)
  // ---------------------------------------------------------
  const handleLineClick = (lineNo: number, shiftKey: boolean) => {
    // First click sets start; shift-click sets end.
    if (startLine == null || (startLine != null && endLine != null && !shiftKey)) {
      setStartLine(lineNo);
      setEndLine(null);
      return;
    }

    if (shiftKey && startLine != null) {
      setEndLine(lineNo);
      return;
    }

    // normal click toggles end if start exists
    if (startLine != null && endLine == null) {
      setEndLine(lineNo);
    }
  };

  const clearSelection = () => {
    setStartLine(null);
    setEndLine(null);
  };

  // ---------------------------------------------------------
  // SAVE RANGE AS QUESTION
  // ---------------------------------------------------------
  const saveRange = async () => {
    if (!paperId) return toast.error("Missing paperId");
    if (!questionNumber.trim()) return toast.error("Enter question number (e.g. 5(a))");
    if (!normalizedRange) return toast.error("Select start and end lines");

    const { from, to } = normalizedRange;

    setSaving(true);
    try {
      const res = await fetch("/api/pyp/create-from-range", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pyp_paper_id: paperId,
          question_number: questionNumber.trim(),
          start_line: from,
          end_line: to,
          marks: marks.trim() ? Number(marks) : null,
        }),
      });

      const json = await (async () => {
        try {
          return await parseJsonSafe(res);
        } catch (err) {
          // If parsing fails, attempt to read text to provide more context in logs
          try {
            const txt = await res.text();
            console.error("SaveRange non-JSON response:", txt);
          } catch (e) {
            /* ignore */
          }
          throw err;
        }
      })();

      if (!res.ok) {
        toast.error(json.error || "Save failed");
        return;
      }

      // The /api/pyp/create-from-range returns { success: true, question }
      const savedRow = json?.question ?? json?.data ?? null;

      toast.success(`Saved ${questionNumber.trim()} (${from}–${to})`);
      setQuestionNumber("");
      setMarks("");
      clearSelection();

      if (savedRow && savedRow.id) {
        setLastSaved({
          id: savedRow.id,
          question_number: savedRow.question_number,
          line_range: savedRow.line_range ?? `${from}-${to}`,
          question_order: savedRow.question_order ?? null,
        });
      }

      await loadSaved();

      // Auto-open and highlight the saved item, then scroll into view
      try {
        const id = savedRow?.id;
        if (id) {
          setOpenQuestionId(id);
          setHighlightId(id);
          // allow DOM to render
          setTimeout(() => {
            const el = savedRefs.current[id];
            if (el) {
              el.scrollIntoView({ behavior: "smooth", block: "center" });
            }
          }, 100);
          // remove highlight after 3s
          setTimeout(() => setHighlightId(null), 3000);
        }
      } catch (e) {
        console.error("Failed to scroll to saved item:", e);
      }
    } catch (e) {
      console.error(e);
      toast.error("Unexpected error");
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------
  // DELETE QUESTION
  // ---------------------------------------------------------
  const deleteQuestion = async (id: string) => {
    setDeletingId(id);
    try {
      const { error } = await supabase.from("pyp_questions").delete().eq("id", id);
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Deleted");
      if (openQuestionId === id) setOpenQuestionId(null);
      await loadSaved();
    } finally {
      setDeletingId(null);
    }
  };

  // ---------------------------------------------------------
  // UI
  // ---------------------------------------------------------
  if (loading) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      </div>
    );
  }

  return (
    <div className="h-[78vh] grid grid-cols-12 gap-3">
      {/* LEFT: PDF */}
      <div className="col-span-4 border rounded-md overflow-hidden bg-white">
        <div className="px-3 py-2 border-b flex items-center justify-between">
          <div className="font-medium text-sm">PDF</div>
          {!pdfUrl && <div className="text-xs text-muted-foreground">No PDF</div>}
        </div>
        {pdfUrl ? (
          <iframe src={pdfUrl} className="w-full h-full" />
        ) : (
          <div className="p-3 text-xs text-muted-foreground">No PDF URL found.</div>
        )}
      </div>

  {/* MIDDLE: RECONSTRUCTED + RANGE SELECT */}
  <div className="col-span-5 border rounded-md bg-white flex flex-col overflow-hidden h-full">
        <div className="px-3 py-2 border-b">
          <div className="flex items-center justify-between">
            <div className="font-medium text-sm">Reconstructed Paper</div>
            <div className="text-xs text-muted-foreground">
              Lines: {maxLine || 0}
            </div>
          </div>

          {/* Selection Controls */}
          <div className="mt-2 grid grid-cols-12 gap-2 items-end">
            <div className="col-span-3">
              <Label className="text-xs">Start</Label>
              <Input
                value={startLine ?? ""}
                onChange={(e) => setStartLine(e.target.value ? Number(e.target.value) : null)}
                placeholder="e.g. 120"
              />
            </div>

            <div className="col-span-3">
              <Label className="text-xs">End</Label>
              <Input
                value={endLine ?? ""}
                onChange={(e) => setEndLine(e.target.value ? Number(e.target.value) : null)}
                placeholder="e.g. 170"
              />
            </div>

            <div className="col-span-3">
              <Label className="text-xs">Question No.</Label>
              <Input
                value={questionNumber}
                onChange={(e) => setQuestionNumber(e.target.value)}
                placeholder="5(a)"
              />
            </div>

            <div className="col-span-3">
              <Label className="text-xs">Marks</Label>
              <Input
                value={marks}
                onChange={(e) => setMarks(e.target.value)}
                placeholder="10"
              />
            </div>

            <div className="col-span-12 flex gap-2 mt-2">
              <Button onClick={saveRange} disabled={saving || !normalizedRange || !questionNumber.trim()}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                Save Selected Range
              </Button>
              <Button variant="outline" onClick={clearSelection}>
                Clear Selection
              </Button>
              <Button variant="outline" onClick={copySelection} disabled={!normalizedRange || !selectedText}>
                Copy Selection
              </Button>
            </div>

            {/* Small UI: last saved quick info */}
            {lastSaved && (
              <div className="col-span-12 mt-2">
                <div className="p-2 rounded bg-green-50 border border-green-100 flex items-center justify-between">
                  <div className="text-sm">
                    Saved: <span className="font-medium">{lastSaved.question_number}</span>
                    {lastSaved.line_range && (
                      <span className="text-xs text-muted-foreground"> — {lastSaved.line_range}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          await loadSaved();
                          const id = lastSaved.id;
                          setOpenQuestionId(id);
                          setHighlightId(id);
                          setTimeout(() => {
                            const el = savedRefs.current[id];
                            if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
                          }, 100);
                          setTimeout(() => setHighlightId(null), 3000);
                        } catch (e) {
                          console.error("Failed to view saved question:", e);
                        }
                      }}
                    >
                      View
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setLastSaved(null)}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {normalizedRange && (
              <div className="col-span-12 text-xs text-muted-foreground">
                Selected: <span className="font-medium">{normalizedRange.from}</span> →{" "}
                <span className="font-medium">{normalizedRange.to}</span>
                {"  "} (Tip: click a line to set start, shift+click to set end)
              </div>
            )}
          </div>
        </div>

        {/* Line list */}
        <ScrollArea className="flex-1 h-full">
          <div className="font-mono text-[12px] min-h-full">
            {lines.map((line, idx) => {
              const lineNo = idx + 1;

              const inRange =
                normalizedRange &&
                lineNo >= normalizedRange.from &&
                lineNo <= normalizedRange.to;

              const isStart = startLine === lineNo;
              const isEnd = endLine === lineNo;

              return (
                <div
                  key={lineNo}
                  className={[
                    "grid grid-cols-[64px_1fr] gap-2 px-3 py-1 cursor-pointer select-none",
                    inRange ? "bg-yellow-50" : "",
                    isStart ? "outline outline-blue-500" : "",
                    isEnd ? "outline outline-green-500" : "",
                    "hover:bg-muted/40",
                  ].join(" ")}
                  onClick={(e) => handleLineClick(lineNo, e.shiftKey)}
                >
                  <div className="text-muted-foreground text-right pr-2">
                    {lineNo}
                  </div>
                  <div className="whitespace-pre-wrap wrap-break-word">
                    {line.length ? line : " "}
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>

        {/* Selected preview */}
        <div className="border-t p-3">
          <div className="text-xs font-medium mb-1">Selected Preview (verbatim)</div>
          <pre className="text-xs whitespace-pre-wrap leading-relaxed max-h-[140px] overflow-auto bg-muted/30 p-2 rounded">
            {selectedText || "No selection yet."}
          </pre>
        </div>
      </div>

  {/* RIGHT: SAVED QUESTIONS */}
  <div className="col-span-3 border rounded-md bg-white flex flex-col overflow-hidden h-full">
        <div className="px-3 py-2 border-b flex items-center justify-between">
          <div className="font-medium text-sm">Saved Questions</div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadSaved}>
              Refresh
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setSavedCollapsed((s) => !s)}
            >
              {savedCollapsed ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>

        {savedCollapsed ? (
          <div className="p-3 text-xs text-muted-foreground">
            Saved Questions: {saved.length} (collapsed)
          </div>
        ) : (
          <ScrollArea className="flex-1 h-full">
          <div className="p-2 space-y-2">
            {saved.length === 0 ? (
              <div className="text-xs text-muted-foreground p-2">
                No questions saved yet.
              </div>
            ) : (
              saved.map((q) => {
                const display = (q.raw_chunk ?? q.question_text ?? "").toString();
                const isOpen = openQuestionId === q.id;

                return (
                    <div
                      key={q.id}
                      ref={(el) => {
                        // callback ref must return void — store element in map for scrolling
                        savedRefs.current[q.id] = el;
                      }}
                      className={[
                        "border rounded-md overflow-hidden",
                        q.id === highlightId ? "ring-2 ring-green-300 animate-pulse" : "",
                      ].join(" ")}
                    >
                    <button
                      type="button"
                      className="w-full text-left px-3 py-2 hover:bg-muted/40"
                      onClick={() => setOpenQuestionId(isOpen ? null : q.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-sm">
                          {q.question_number || "?"}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          #{q.question_order ?? "-"}
                        </div>
                      </div>
                        <div className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {previewTwoLines(display)}
                        </div>
                      {q.line_range && (
                        <div className="text-[11px] text-muted-foreground mt-1">
                          Range: {q.line_range}
                        </div>
                      )}
                    </button>

                    {isOpen && (
                      <div className="px-3 pb-3 space-y-2">
                        <pre className="text-xs whitespace-pre-wrap leading-relaxed bg-muted/30 p-2 rounded">
                          {display}
                        </pre>

                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => deleteQuestion(q.id)}
                          disabled={deletingId === q.id}
                        >
                          {deletingId === q.id ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : (
                            <Trash2 className="h-4 w-4 mr-2" />
                          )}
                          Delete
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </ScrollArea>
        )}
      </div>
    </div>
  );
}
