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
  selectedResources: {
    id: string;
    title: string | null;
    content_type: string | null;
    file_path: string | null;
  }[];
  hierarchyContext: any;
  onAISendAction: (
    purpose: string,
    prompt: string,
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
  const [purpose, setPurpose] = useState("");
  const [promptTemplates, setPromptTemplates] = useState<PromptTemplate[]>([]);
  const [editablePrompt, setEditablePrompt] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [result, setResult] = useState<string | null>(null);

  /* ===========================
      LOAD PROMPT TEMPLATES
     ===========================*/
  useEffect(() => {
    if (open) fetchPromptTemplates();
  }, [open]);

  const fetchPromptTemplates = async () => {
    console.log("📥 [Modal] Fetching prompt templates…");

    const { data, error } = await supabase
      .from("ai_prompt_templates")
      .select("*")
      .eq("is_active", true)
      .order("title");

    if (error) {
      console.error("❌ Template Fetch Error:", error);
      return;
    }

    console.log("📦 Templates Loaded:", data.length);

    setPromptTemplates(data);
  };

  /* ===========================
      LISTEN TO “openSendToAI”
     ===========================*/
  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent;
      const targetPurpose = ce.detail?.purpose;

      console.log("🎯 [Modal] openSendToAI received:", ce.detail);

      if (targetPurpose) setPurpose(targetPurpose);

      // Reset state
      setStep(1);
      setResult(null);
      setLoading(false);
      setCustomPrompt("");
      setEditablePrompt("");
    };

    window.addEventListener("openSendToAI", handler as EventListener);
    return () =>
      window.removeEventListener("openSendToAI", handler as EventListener);
  }, []);

  /* ===========================
      FINAL PROMPT BUILDER
     ===========================*/
  const buildFinalPrompt = () => {
    const template = promptTemplates.find((t) => t.purpose_key === purpose);
    if (!template) return "";

    const hierarchy = `
=== HIERARCHY CONTEXT ===
Course:  ${hierarchyContext?.course?.name}
Level:   ${hierarchyContext?.level?.name}
Group:   ${hierarchyContext?.group?.name}
Paper:   ${hierarchyContext?.paper?.name}
Subject: ${hierarchyContext?.subject?.name}
Chapter: ${hierarchyContext?.chapter?.name}
=========================
`;

    const resourcesBlock = `
=== FILE INPUTS ===
${selectedResources
  .map(
    (r, idx) =>
      `${idx + 1}. ${r.title}
File Path: ${r.file_path || "NULL"}`
  )
  .join("\n")}
`;

    const finalPrompt = `
${template.system_prompt}

${template.user_prompt || ""}

${hierarchy}

${resourcesBlock}

RULES:
- Use ONLY provided files
- No hallucination
- Output JSON only
    `.trim();

    console.log("🧩 [Modal] Prompt Built:", finalPrompt);

    return finalPrompt;
  };

  /* ===========================
      BUILD PROMPT ONLY WHEN SAFE
     ===========================*/
  useEffect(() => {
    if (!open) return;
    if (!purpose) return;
    if (promptTemplates.length === 0) return;

    console.log("⚡ [Modal] Rebuilding prompt after templates load");

    const p = buildFinalPrompt();
    if (p) setEditablePrompt(p);
  }, [open, purpose, promptTemplates]);

  const handleContinue = () => {
    if (!editablePrompt) setEditablePrompt(buildFinalPrompt());
    setStep(2);
  };

  /* ===========================
      SEND TO AI
     ===========================*/
  const handleSend = async () => {
    setLoading(true);
    setResult(null);

    console.log("🚀 [Modal] Sending to AI…", {
      purpose,
      promptLength: editablePrompt?.length,
      resources: selectedResources,
    });

    try {
      const output = await onAISendAction(
        purpose,
        editablePrompt,
        selectedResources
      );

      console.log("📥 [Modal] AI Output:", output);

      setResult(output);
    } catch (err) {
      console.error("💥 [Modal] AI Run Error:", err);
      setResult("❌ Error processing with AI.");
    }

    setLoading(false);
  };

  /* ===========================
      RENDER UI
     ===========================*/
  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onCloseAction()}>
      <DialogContent className="w-[90vw] sm:max-w-[90vw] p-0 rounded-xl">
        <div className="p-6 max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Brain className="w-5 h-5 text-blue-500" /> Send to AI
            </DialogTitle>
            <DialogDescription>
              {selectedResources.length} resource(s) selected
            </DialogDescription>
          </DialogHeader>

          {/* ---------- STEP 1 ---------- */}
          {step === 1 && (
            <div className="space-y-4 mt-4">
              <RadioGroup
                value={purpose}
                onValueChange={(v) => {
                  setPurpose(v);
                }}
              >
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
                  placeholder="Write custom prompt"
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

          {/* ---------- STEP 2 ---------- */}
          {step === 2 && (
            <div>
              {loading ? (
                <div className="flex flex-col items-center py-10">
                  <Loader2 className="w-8 h-8 animate-spin" />
                  <p>Processing…</p>
                </div>
              ) : !result ? (
                <DialogFooter>
                  <Button onClick={handleSend}>Send to AI</Button>
                </DialogFooter>
              ) : (
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-4 space-y-6"
                >
                  <div className="flex items-center gap-2 text-green-500">
                    <CheckCircle2 className="w-5 h-5" />
                    <span className="font-medium">AI Output Ready</span>
                  </div>

                  <ScrollArea className="h-[60vh] border rounded-lg p-3 bg-gray-50">
                    <pre className="text-xs whitespace-pre-wrap">{result}</pre>
                  </ScrollArea>

                  <DialogFooter>
                    <Button
                      onClick={() => navigator.clipboard.writeText(result!)}
                    >
                      Copy Result
                    </Button>
                    <Button variant="outline" onClick={() => setStep(1)}>
                      Back
                    </Button>
                    <Button variant="secondary" onClick={() => setResult(null)}>
                      <RefreshCw className="mr-1 w-4 h-4" /> Regenerate
                    </Button>
                  </DialogFooter>
                </motion.div>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
