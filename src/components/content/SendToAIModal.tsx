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

type SendToAIModalProps = {
  open: boolean;
  onCloseAction: () => void;
  selectedResources: any[];
  hierarchyContext: any;
  onAISendAction: (
    purpose: string,
    builtPrompt: string,
    selectedResources: any[]
  ) => Promise<string>;
};



export default function SendToAIModal({
  open,
  onCloseAction,
  selectedResources,
  hierarchyContext,
  onAISendAction,
}: SendToAIModalProps) {
  const [purpose, setPurpose] = useState<string>("");
  const [promptTemplates, setPromptTemplates] = useState<PromptTemplate[]>([]);
  const [editablePrompt, setEditablePrompt] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [result, setResult] = useState<string | null>(null);

  /* ---------- LISTEN TO "openSendToAI" FROM AIOutputs ---------- */
  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent;
      const detail = ce.detail || {};
      if (!detail) return;

      const targetPurpose = detail.purpose as string | undefined;
      if (!targetPurpose) return;

      console.log("🎯 [SendToAIModal] openSendToAI received:", detail);
      setPurpose(targetPurpose);
      setStep(1);
      setResult(null);
      setLoading(false);
      setCustomPrompt("");
      setEditablePrompt("");
    };

    window.addEventListener("openSendToAI", handler as EventListener);
    return () => {
      window.removeEventListener("openSendToAI", handler as EventListener);
    };
  }, []);

  /* ---------- FETCH PROMPTS FROM SUPABASE ---------- */
  useEffect(() => {
    if (open) {
      fetchPromptTemplates();
    }
  }, [open]);

  const fetchPromptTemplates = async () => {
    const { data, error } = await supabase
      .from("ai_prompt_templates")
      .select("*")
      .eq("is_active", true)
      .not("purpose_key", "in", "(mind_map,concept_tree,interactive_concept_tree)")
      .order("title");

    if (error) {
      console.error("❌ Error fetching prompt templates:", error);
      return;
    }

    if (data) {
      setPromptTemplates(data);

      // If the current purpose was set by openSendToAI and exists, keep it
      const exists = data.some((t) => t.purpose_key === purpose);

      if (!exists) {
        const defaultTemplate =
          data.find((t) => t.purpose_key === "chapter_tree") ||
          data.find((t) => t.purpose_key === "interactive_chapter_tree") ||
          data[0];

        if (defaultTemplate) {
          setPurpose(defaultTemplate.purpose_key);
        }
      }
    }
  };

  /* ---------- BUILD FINAL PROMPT ---------- */
  const buildFinalPrompt = () => {
    const template = promptTemplates.find((t) => t.purpose_key === purpose);
    if (!template) return "";

    const { system_prompt, user_prompt } = template;

    const hierarchy = `
=== HIERARCHY CONTEXT ===
Course:  ${hierarchyContext?.course?.name || hierarchyContext?.course?.course_name}
Level:   ${hierarchyContext?.level?.name || hierarchyContext?.level?.level_name}
Group:   ${hierarchyContext?.group?.name || hierarchyContext?.group?.group_name}
Paper:   ${hierarchyContext?.paper?.name || hierarchyContext?.paper?.paper_title}
Subject: ${hierarchyContext?.subject?.name || hierarchyContext?.subject?.subject_name}
Chapter: ${hierarchyContext?.chapter?.name || hierarchyContext?.chapter?.chapter_name}
=========================
`;

   const resourcesBlock = `
=== SELECTED RESOURCES ===
${selectedResources
  .map((res, idx) => `${idx + 1}. ${res.title || res.name} (${res.content_type})`)
  .join("\n")}
=========================
`;


    return `
${system_prompt}

${user_prompt || ""}

${hierarchy}

${resourcesBlock}

IMPORTANT RULES:
- Use ONLY the provided hierarchy + resources.
- No hallucination.
- Output MUST be valid JSON.
- No markdown.
- No explanation outside JSON.
- Output format must follow instructions exactly.
`.trim();
  };

  /* ---------- RESET LOGIC ON OPEN ---------- */
  useEffect(() => {
    if (!open) {
      setStep(1);
      setLoading(false);
      setResult(null);
      setEditablePrompt("");
      setCustomPrompt("");
      return;
    }

    const p = buildFinalPrompt();
    if (p) {
      setEditablePrompt(p);
    }
  }, [open, purpose, promptTemplates]);

  const handleContinue = () => {
    if (!editablePrompt) setEditablePrompt(buildFinalPrompt());
    setStep(2);
  };

  const handleSend = async () => {
    setLoading(true);
    setResult(null);
    try {
      const aiResult = await onAISendAction(
  purpose,
  editablePrompt,
  selectedResources
);

      setResult(aiResult);
    } catch (err) {
      setResult("❌ Error processing with AI.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  /* ---------- HELPER: map purpose → chapter column key ---------- */
  const mapPurposeToColumn = (p: string): string | null => {
    // Normalise various keys to chapter table column names
    if (
      p === "chapter_tree" ||
      p === "interactive_chapter_tree" ||
      p === "concept-tree-json"
    ) {
      return "chapter_tree";
    }
    if (p === "teaching_plan" || p === "teaching-plan") return "teaching_plan";
    if (p === "question_bank" || p === "questions") return "question_bank";
    if (p === "summary") return "summary";
    if (p === "ai_keywords" || p === "keywords") return "ai_keywords";
    return null;
  };

  /* ---------- HELPER: update ai_meta in chapters ---------- */
  const updateAiMeta = async (
    chapterId: string,
    key: string,
    metaPatch: Record<string, any>
  ) => {
    try {
      const { data: existing, error: metaErr } = await supabase
        .from("chapters")
        .select("ai_meta")
        .eq("id", chapterId)
        .single();

      if (metaErr) {
        console.error("❌ Error loading ai_meta:", metaErr);
      }

      const currentMeta = existing?.ai_meta || {};
      const newMeta = {
        ...currentMeta,
        [key]: {
          ...(currentMeta?.[key] || {}),
          ...metaPatch,
        },
      };

      const { error: updateErr } = await supabase
        .from("chapters")
        .update({ ai_meta: newMeta })
        .eq("id", chapterId);

      if (updateErr) {
        console.error("❌ Error updating ai_meta:", updateErr);
      } else {
        console.log("✅ ai_meta updated for key:", key, newMeta[key]);
      }
    } catch (e) {
      console.error("💥 Unexpected ai_meta update error:", e);
    }
  };

  /* ---------- SAVE BUTTON HANDLER (WITH META) ---------- */
  const handleSave = async () => {
    console.log("🟦 [Save] Button clicked, purpose:", purpose);

    const chapterId = hierarchyContext?.chapter?.id;
    if (!chapterId) {
      console.error("❌ [Save] chapterId missing", hierarchyContext);
      alert("❌ Cannot save: Chapter ID missing.");
      return;
    }

    if (!result) {
      alert("❌ No AI result available to save.");
      return;
    }

    const colKey = mapPurposeToColumn(purpose);
    if (!colKey) {
      alert(
        `❌ Unknown purpose "${purpose}". Please ensure purpose_key matches chapter column names.`
      );
      return;
    }

    const now = new Date().toISOString();

    // ====== SPECIAL CASE: CHAPTER TREE (JSON + existing API route) ======
    if (colKey === "chapter_tree") {
      let raw = result.trim();
      console.log("📝 [SaveTree] Raw AI result:", raw);

      if (raw.startsWith("```")) {
        const firstBrace = raw.indexOf("{");
        const lastBrace = raw.lastIndexOf("}");
        if (firstBrace !== -1 && lastBrace !== -1) {
          raw = raw.slice(firstBrace, lastBrace + 1);
          console.log(
            "✂️ [SaveTree] Stripped code fences, cleaned JSON:",
            raw
          );
        }
      }

      let parsedTree: any;
      try {
        parsedTree = JSON.parse(raw);
        console.log("🟩 [SaveTree] Parsed Tree:", parsedTree);
      } catch (err) {
        console.error("❌ [SaveTree] JSON parse error:", err, raw);
        alert(
          "⚠️ AI output is not valid JSON even after cleaning. Please check console."
        );
        return;
      }

      try {
        console.log("📤 [SaveTree] Sending POST → /api/chapter-tree/save");
        const res = await fetch("/api/chapter-tree/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chapter_id: chapterId,
            tree: parsedTree,
          }),
        });

        const text = await res.text();
        console.log("📥 [SaveTree] Response:", res.status, text);

        if (!res.ok) {
          alert("❌ Failed to save chapter tree. Check console for details.");
          return;
        }

        // Build TITLE from JSON content (Option B: smart, based on content)
        const treeTitle =
          parsedTree.chapter ||
          hierarchyContext?.chapter?.chapter_name ||
          "Interactive Chapter Tree";

        await updateAiMeta(chapterId, "chapter_tree", {
          title: treeTitle,
          updated_at: now,
          model: "gpt-5.1-mini",
          source_resources: selectedResources.map((r: any) => ({
            id: r.id,
            title: r.title || r.name || "Untitled",
            type: r.content_type || "unknown",
          })),
        });

        alert("✅ Chapter Tree saved successfully!");
      } catch (err) {
        console.error("💥 [SaveTree] Network error:", err);
        alert("❌ Network error while saving tree.");
      }

      return;
    }

    // ====== OTHER OUTPUTS: TEACHING PLAN / QUESTION BANK / SUMMARY / KEYWORDS ======
    try {
      const updatePayload: any = {};
      updatePayload[colKey] = result; // result is markdown / text

      // Load existing ai_meta and update
      const titleBase =
        hierarchyContext?.chapter?.chapter_name ||
        hierarchyContext?.chapter?.name ||
        "Chapter";

      let suffix = "";
      if (colKey === "teaching_plan") suffix = "Teaching Module";
      if (colKey === "question_bank") suffix = "Question Bank";
      if (colKey === "summary") suffix = "Revision Summary";
      if (colKey === "ai_keywords") suffix = "Keyword List";

      const metaTitle = `${titleBase} — ${suffix || colKey}`;

      const { data: existing, error: metaErr } = await supabase
        .from("chapters")
        .select("ai_meta")
        .eq("id", chapterId)
        .single();

      if (metaErr) {
        console.error("❌ Error loading ai_meta:", metaErr);
      }

      const currentMeta = existing?.ai_meta || {};
      const newMeta = {
        ...currentMeta,
        [colKey]: {
          ...(currentMeta?.[colKey] || {}),
          title: metaTitle,
          updated_at: now,
          model: "gpt-5.1-mini",
          source_resources: selectedResources.map((r: any) => ({
            id: r.id,
            title: r.title || r.name || "Untitled",
            type: r.content_type || "unknown",
          })),
        },
      };

      updatePayload.ai_meta = newMeta;

      console.log("📤 [Save] Updating chapter with payload:", updatePayload);
      const { error: updateErr } = await supabase
        .from("chapters")
        .update(updatePayload)
        .eq("id", chapterId);

      if (updateErr) {
        console.error("❌ Error updating chapter outputs:", updateErr);
        alert("❌ Failed to save AI output. Check console.");
        return;
      }

      alert("✅ AI output saved to chapter!");
    } catch (err) {
      console.error("💥 [Save] Error:", err);
      alert("❌ Error saving AI output.");
    }
  };

  /* ---------- RENDER ---------- */
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onCloseAction()}>
      <DialogContent className="w-[90vw] sm:max-w-[90vw] p-0 rounded-2xl bg-white/10 backdrop-blur-md border border-white/10">
        <div className="max-h-[85vh] overflow-y-auto p-6">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-semibold">
              <Brain className="w-5 h-5 text-blue-400" /> Send to AI
            </DialogTitle>
            <DialogDescription>
              Selected: {selectedResources.length} resource
              {selectedResources.length !== 1 && "s"}
            </DialogDescription>
          </DialogHeader>

          {/* ---------- STEP 1 ---------- */}
          {step === 1 && (
            <div className="space-y-4 mt-4">
              <RadioGroup
                value={purpose}
                onValueChange={(val) => {
                  setPurpose(val);
                  const p = buildFinalPrompt();
                  setEditablePrompt(p);
                }}
                className="space-y-3"
              >
                {promptTemplates.map((p) => (
                  <div key={p.id} className="flex items-center space-x-2">
                    <RadioGroupItem value={p.purpose_key} id={p.purpose_key} />
                    <Label htmlFor={p.purpose_key}>{p.title}</Label>
                  </div>
                ))}

                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="custom" id="custom" />
                  <Label htmlFor="custom">🧠 Custom Prompt</Label>
                </div>
              </RadioGroup>

              {purpose === "custom" && (
                <Textarea
                  value={customPrompt}
                  onChange={(e) => {
                    setCustomPrompt(e.target.value);
                    setEditablePrompt(e.target.value);
                  }}
                  placeholder="Type your custom prompt"
                  className="mt-3 min-h-[150px]"
                />
              )}

              <div className="mt-4 p-3 bg-white/5 border border-white/10 rounded-lg">
                <h4 className="font-semibold text-blue-300 mb-2">
                  Prompt Preview
                </h4>
                <Textarea
                  value={editablePrompt}
                  onChange={(e) => setEditablePrompt(e.target.value)}
                  className="min-h-[250px]"
                />
              </div>

              <DialogFooter>
                <Button onClick={handleContinue}>Continue →</Button>
              </DialogFooter>
            </div>
          )}

          {/* ---------- STEP 2 ---------- */}
          {step === 2 && (
            <>
              {loading && (
                <div className="flex flex-col items-center py-10">
                  <Loader2 className="w-8 h-8 animate-spin text-blue-400" />
                  <p className="text-sm mt-3">Processing...</p>
                </div>
              )}

              {!loading && !result && (
                <DialogFooter>
                  <Button onClick={handleSend}>Send to AI</Button>
                </DialogFooter>
              )}

              {!loading && result && (
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 space-y-6"
                >
                  <div className="flex items-center gap-2 text-green-400">
                    <CheckCircle2 className="w-5 h-5" />
                    <span className="text-lg font-medium">
                      AI Response Ready
                    </span>
                  </div>

                  <div className="bg-white/10 border border-white/10 p-4 rounded-md">
                    <p>
                      <strong>Purpose:</strong> {purpose}
                    </p>
                    <p className="text-xs text-gray-400 whitespace-pre-wrap">
                      {editablePrompt}
                    </p>
                  </div>

                  <div className="border bg-white/5 rounded-md p-6 text-white">
                    <h4 className="text-blue-300 mb-3 font-semibold">
                      Output Preview
                    </h4>
                    <ScrollArea className="h-[60vh]">
                      <pre className="text-xs whitespace-pre-wrap">
                        {result}
                      </pre>
                    </ScrollArea>
                  </div>

                  <DialogFooter>
                    <Button variant="default" onClick={handleSave}>
                      Save
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() =>
                        navigator.clipboard.writeText(editablePrompt)
                      }
                    >
                      Copy Prompt
                    </Button>
                    <Button
                      variant="outline"
                      disabled={!result}
                      onClick={() => navigator.clipboard.writeText(result!)}
                    >
                      Copy Result
                    </Button>
                    <Button variant="outline" onClick={() => setStep(1)}>
                      ← Back
                    </Button>
                    <Button variant="secondary" onClick={() => setResult(null)}>
                      <RefreshCw className="w-4 h-4 mr-1" /> Regenerate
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
