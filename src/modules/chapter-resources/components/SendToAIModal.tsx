"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

import { Loader2, Brain, CheckCircle2, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";
import { getHierarchyByChapter } from "@/modules/chapter-resources/services/getHierarchyByChapter";

/* ------------------------------------------------------------------ */
/* TYPES */
/* ------------------------------------------------------------------ */

type PromptTemplate = {
  id: string;
  purpose_key: string;
  title: string;
  description: string | null;
  system_prompt: string;
  user_prompt: string | null;
  output_type: string;
  is_active: boolean;
};

export type ResourceMeta = {
  id: string;
  title: string | null;
  content_type: string | null;

  file_path: string | null;
  storage_path: string | null;
  file_url: string | null;

  extracted_text: string | null;
  transcript_text: string | null;
};

type SendToAIModalProps = {
  open: boolean;
  onCloseAction: () => void;
  selectedResources: ResourceMeta[];
  hierarchyContext: any;

  onAISendAction: (
    purpose: string,
    prompt: string,
    selectedResources: ResourceMeta[],
    chapterId: string,
    saveToDb?: boolean
  ) => Promise<{ result: string; thread_id?: string | null }>;

  initialPurpose?: string;
  chapterIdOverride?: string;
  pypIdOverride?: string;
};

type ChatMessage = {
  role: "user" | "assistant";
  text: string;
};

/* ------------------------------------------------------------------ */
/* COMPONENT */
/* ------------------------------------------------------------------ */

export default function SendToAIModal({
  open,
  onCloseAction,
  selectedResources,
  hierarchyContext,
  onAISendAction,
  initialPurpose,
  chapterIdOverride,
  pypIdOverride,
}: SendToAIModalProps) {
  /* ------------------------------------------------------------------ */
  /* STATE */
  /* ------------------------------------------------------------------ */

  const [purpose, setPurpose] = useState<string>(initialPurpose || "");
  const [promptTemplates, setPromptTemplates] = useState<PromptTemplate[]>([]);
  const [editablePrompt, setEditablePrompt] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [result, setResult] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [threadId, setThreadId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  const [resolvedHierarchy, setResolvedHierarchy] = useState<any>(null);

  /* ------------------------------------------------------------------ */
  /* EFFECT: LOG WHEN OPENED */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (open) {
      console.log("🟢 SendToAIModal OPEN");
      console.log("📌 initialPurpose:", initialPurpose);
      console.log("📁 Selected Resources:", selectedResources);
    }
  }, [open]);

  /* ------------------------------------------------------------------ */
  /* RESET WHEN OPEN/PURPOSE CHANGES */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (open && initialPurpose) {
      setPurpose(initialPurpose);
      setStep(1);
      setResult(null);
      setCustomPrompt("");
      setChatMessages([]);
      setChatInput("");
      setThreadId(null);
    }
  }, [open, initialPurpose]);

  /* ------------------------------------------------------------------ */
  /* LOAD PROMPT TEMPLATES */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (!open) return;
    fetchPromptTemplates();
  }, [open]);

  async function fetchPromptTemplates() {
    const { data } = await supabase
      .from("ai_prompt_templates")
      .select("*")
      .eq("is_active", true)
      .order("title");

    setPromptTemplates(data || []);
  }

  /* ------------------------------------------------------------------ */
  /* LOAD HIERARCHY CONTEXT */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (!open) return;

    async function load() {
      const chapterId =
        chapterIdOverride || hierarchyContext?.chapter?.id;

      if (!chapterId) return;

      const full = await getHierarchyByChapter(chapterId);
      setResolvedHierarchy(full);
    }

    load();
  }, [open, chapterIdOverride, hierarchyContext]);

  /* ------------------------------------------------------------------ */
  /* BUILD FINAL PROMPT */
  /* ------------------------------------------------------------------ */

  const buildFinalPrompt = () => {
    const template = promptTemplates.find((t) => t.purpose_key === purpose);
    if (!template) return "";

    const hierarchy = resolvedHierarchy
      ? `
=== HIERARCHY CONTEXT ===
Course:  ${resolvedHierarchy.course?.name}
Level:   ${resolvedHierarchy.level?.name}
Group:   ${resolvedHierarchy.group?.name}
Paper:   ${resolvedHierarchy.paper?.name}
Subject: ${resolvedHierarchy.subject?.name}
Chapter: ${resolvedHierarchy.chapter?.name}
=========================`
      : "";

    const resourcesBlock = `
=== FILE INPUTS ===
${selectedResources
        .map(
          (r, idx) =>
            `${idx + 1}. ${r.title}
File Path: ${r.file_path || r.storage_path || r.file_url}`
        )
        .join("\n")}
`;

    return `
${template.system_prompt}

${template.user_prompt || ""}

${hierarchy}

${resourcesBlock}

RULES:
- Use ONLY provided files.
- No hallucination.
- Output JSON only.
`.trim();
  };

  /* ------------------------------------------------------------------ */
  /* UPDATE PROMPT WHEN PURPOSE CHANGES */
  /* ------------------------------------------------------------------ */

  useEffect(() => {
    if (!open || !purpose || !promptTemplates.length) return;
    const built = buildFinalPrompt();
    if (built) setEditablePrompt(built);
  }, [purpose, promptTemplates, open]);

  /* ------------------------------------------------------------------ */
  /* STEP HANDLER */
  /* ------------------------------------------------------------------ */

  const handleContinue = () => {
    if (!editablePrompt) setEditablePrompt(buildFinalPrompt());
    setStep(2);
  };

  /* ------------------------------------------------------------------ */
  /* SPECIAL MODE: CHAPTER TREE GENERATION */
  /* ------------------------------------------------------------------ */

  async function handleChapterTreeGenerate() {
    console.log("🌳 GENERATING CHAPTER TREE...");

    setLoading(true);
    setResult(null);
    setThreadId(null);
    setChatMessages([]);

    const chapterId =
      chapterIdOverride || hierarchyContext?.chapter?.id;

    const res = await fetch("/api/chapter-tree/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chapter_id: chapterId, mode: "preview" }),
    });

    const data = await res.json();

    setResult(JSON.stringify(data.tree || data, null, 2));

    setChatMessages([
      {
        role: "assistant",
        text:
          "Chapter Tree generated successfully. Chat refinements are disabled for this mode.",
      },
    ]);

    setLoading(false);
  }

  /* ------------------------------------------------------------------ */
  /* NORMAL AI SEND */
  /* ------------------------------------------------------------------ */

  const handleSend = async () => {
    console.log("🚀 SENDING TO AI...");

    if (purpose === "interactive_chapter_tree") {
      await handleChapterTreeGenerate();
      return;
    }

    setLoading(true);
    setResult(null);
    setThreadId(null);
    setChatMessages([]);

    try {
      const { result, thread_id } = await onAISendAction(
        purpose,
        editablePrompt,
        selectedResources,
        chapterIdOverride || hierarchyContext?.chapter?.id,
        true
      );

      setResult(result || "");
      setThreadId(thread_id || null);

      setChatMessages([
        { role: "assistant", text: "Initial output generated." },
      ]);
    } catch (err) {
      setResult("❌ Error communicating with AI.");
    }

    setLoading(false);
  };

  /* ------------------------------------------------------------------ */
  /* CHAT HANDLER */
  /* ------------------------------------------------------------------ */

  const handleChatSend = async () => {
    if (!chatInput.trim()) return;
    if (!threadId) {
      alert("No AI thread yet.");
      return;
    }

    const message = chatInput.trim();
    setChatInput("");

    setChatMessages((prev) => [...prev, { role: "user", text: message }]);
    setChatLoading(true);

    const res = await fetch("/api/ai/chat-continue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ thread_id: threadId, message }),
    });

    const data = await res.json();

    setChatMessages((prev) => [
      ...prev,
      { role: "assistant", text: data.reply || "No response." },
    ]);

    setResult(data.reply || "");
    setChatLoading(false);
  };

  /* ------------------------------------------------------------------ */
  /* SAVE HANDLER */
  /* ------------------------------------------------------------------ */

  const handleSaveToDb = async () => {
    if (!result) {
      alert("Nothing to save.");
      return;
    }

    setSaving(true);

    const res = await fetch("/api/ai/save-output", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chapter_id: chapterIdOverride || hierarchyContext?.chapter?.id,
        pyp_id: pypIdOverride || null,
        purpose,
        output: result,
        selectedResources,
      }),
    });

    if (res.ok) alert("Saved!");
    else alert("Save failed.");

    setSaving(false);
  };

  /* ------------------------------------------------------------------ */
  /* UI RENDERING */
  /* ------------------------------------------------------------------ */

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onCloseAction()}>
      <DialogContent className="w-[90vw] sm:max-w-[90vw] p-0 rounded-xl">
        <div className="p-6 max-h-[85vh] overflow-y-auto">
          {/* HEADER */}
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Brain className="w-5 h-5 text-blue-500" /> Send to AI
            </DialogTitle>
            <DialogDescription>
              {selectedResources.length} resource(s) selected
            </DialogDescription>
          </DialogHeader>

          {/* -------------------------------------- */}
          {/* STEP 1 */}
          {/* -------------------------------------- */}

          {step === 1 && (
            <div className="space-y-4 mt-4">
              <RadioGroup value={purpose} onValueChange={setPurpose}>
                {promptTemplates.map((p) => (
                  <div key={p.id} className="flex items-center space-x-2">
                    <RadioGroupItem id={p.purpose_key} value={p.purpose_key} />
                    <Label htmlFor={p.purpose_key}>{p.title}</Label>
                  </div>
                ))}

                <div className="flex items-center space-x-2">
                  <RadioGroupItem id="custom" value="custom" />
                  <Label htmlFor="custom">Custom Prompt</Label>
                </div>
              </RadioGroup>

              {purpose === "custom" && (
                <Textarea
                  value={customPrompt}
                  onChange={(e) => {
                    setCustomPrompt(e.target.value);
                    setEditablePrompt(e.target.value);
                  }}
                  placeholder="Write custom prompt…"
                />
              )}

              <div>
                <h4 className="font-semibold mb-1">Prompt Preview</h4>
                <Textarea
                  className="min-h-[250px]"
                  value={editablePrompt}
                  onChange={(e) => setEditablePrompt(e.target.value)}
                />
              </div>

              <DialogFooter>
                <Button onClick={handleContinue}>Continue →</Button>
              </DialogFooter>
            </div>
          )}

          {/* -------------------------------------- */}
          {/* STEP 2 — SINGLE FINAL BLOCK (NO DUPLICATES) */}
          {/* -------------------------------------- */}

          {step === 2 && (
            <>
              {/* BEFORE SEND */}
              {!loading && !result && (
                <DialogFooter>
                  <Button onClick={handleSend}>Send to AI</Button>
                </DialogFooter>
              )}

              {/* LOADING */}
              {loading && (
                <div className="flex flex-col items-center py-10">
                  <Loader2 className="w-8 h-8 animate-spin" />
                  <p>Processing…</p>
                </div>
              )}

              {/* RESULT */}
              {result && (
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 space-y-6"
                >
                  <div className="flex items-center gap-2 text-green-500">
                    <CheckCircle2 className="w-5 h-5" />
                    <span className="font-medium">AI Output Ready</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* OUTPUT */}
                    <div>
                      <h4 className="font-semibold mb-2">Final Output</h4>
                      <ScrollArea className="h-[60vh] border rounded-lg p-3 bg-gray-50">
                        <pre className="text-xs whitespace-pre-wrap">
                          {result}
                        </pre>
                      </ScrollArea>
                    </div>

                    {/* CHAT (DISABLED FOR CHAPTER TREE) */}
                    {purpose !== "interactive_chapter_tree" && (
                      <div>
                        <h4 className="font-semibold mb-2">Refine with Chat</h4>

                        <ScrollArea className="h-[48vh] border rounded-lg p-3 bg-white">
                          {chatMessages.length === 0 && (
                            <p className="text-xs text-gray-400">
                              No conversation yet.
                            </p>
                          )}

                          <div className="space-y-2">
                            {chatMessages.map((msg, idx) => (
                              <div
                                key={idx}
                                className={
                                  msg.role === "user"
                                    ? "text-xs bg-indigo-50 text-indigo-900 rounded-lg px-2 py-1 ml-auto max-w-[90%]"
                                    : "text-xs bg-gray-100 text-gray-900 rounded-lg px-2 py-1 mr-auto max-w-[90%]"
                                }
                              >
                                <span className="block font-semibold">
                                  {msg.role === "user" ? "You" : "AI"}
                                </span>
                                <span>{msg.text}</span>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>

                        <div className="flex items-center gap-2 mt-2">
                          <Textarea
                            className="flex-1 text-xs"
                            rows={2}
                            value={chatInput}
                            onChange={(e) => setChatInput(e.target.value)}
                            placeholder='e.g. "Make it exam-focused"'
                          />
                          <Button
                            onClick={handleChatSend}
                            disabled={chatLoading || !threadId}
                          >
                            {chatLoading ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              "Send"
                            )}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>

                  <DialogFooter>
                    <Button
                      onClick={() => navigator.clipboard.writeText(result || "")}
                    >
                      Copy
                    </Button>

                    {/* SAVE DISABLED FOR CHAPTER TREE */}
                    {purpose !== "interactive_chapter_tree" && (
                      <Button
                        className="bg-green-600 text-white"
                        onClick={handleSaveToDb}
                        disabled={saving}
                      >
                        {saving ? "Saving…" : "Save"}
                      </Button>
                    )}

                    <Button variant="outline" onClick={() => setStep(1)}>
                      Back
                    </Button>

                    <Button
                      variant="secondary"
                      onClick={() => {
                        setResult(null);
                        setThreadId(null);
                        setChatMessages([]);
                      }}
                    >
                      <RefreshCw className="mr-1 w-4 h-4" /> Regenerate
                    </Button>
                  </DialogFooter>
                </motion.div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
