"use client";

import { useState, useEffect, type ComponentType, type SVGProps } from "react";
import { supabase } from "@/lib/supabaseClient";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";

import {
  Eye,
  Pencil,
  Trash2,
  RefreshCcw,
  Brain,
  X,
  FolderTree,
  FileText,
  HelpCircle,
  AlignLeft,
  Key,
  ChevronDown,
  ChevronRight,
} from "lucide-react";

import ReactMarkdown from "react-markdown";
import InteractiveTreeViewer from "@/components/content/InteractiveTreeViewer";
import { Textarea } from "@/components/ui/textarea";

/* ------------------------------------------------------------------
   TYPES
------------------------------------------------------------------ */

type AIOutputKey =
  | "chapter_tree"
  | "teaching_plan"
  | "question_bank"
  | "summary"
  | "ai_keywords";

type SourceResourceMeta = {
  id?: string;
  title?: string;
  type?: string;
};

type AIOutputMetaEntry = {
  title?: string;
  updated_at?: string;
  model?: string;
  source_resources?: SourceResourceMeta[];
};

type AIMeta = Record<AIOutputKey, AIOutputMetaEntry | undefined>;

type ChapterAIData = {
  chapter_tree?: unknown;
  teaching_plan?: string | null;
  question_bank?: string | null;
  summary?: string | null;
  ai_keywords?: string | null;
  ai_meta?: AIMeta | null;
};

type IconType = ComponentType<SVGProps<SVGSVGElement>>;

type OutputBlockConfig = {
  key: AIOutputKey;
  title: string;
  type: "json" | "markdown";
  icon: IconType;
};

type AIOutputsProps = {
  chapterId: string;
};

/* ------------------------------------------------------------------
   HELPERS
------------------------------------------------------------------ */

function safeDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* ------------------------------------------------------------------
   OUTPUT BLOCK DEFINITIONS (Option A)
------------------------------------------------------------------ */

const OUTPUT_BLOCKS: OutputBlockConfig[] = [
  { key: "chapter_tree", title: "Interactive Chapter Tree", type: "json", icon: FolderTree },
  { key: "teaching_plan", title: "Teaching Module", type: "markdown", icon: FileText },
  { key: "question_bank", title: "Question Bank", type: "markdown", icon: HelpCircle },
  { key: "summary", title: "Revision Summary", type: "markdown", icon: AlignLeft },
  { key: "ai_keywords", title: "Keyword List", type: "markdown", icon: Key },
];

/* ------------------------------------------------------------------
   SKELETON LOADING UI
------------------------------------------------------------------ */

function SkeletonHeader() {
  return (
    <div className="border border-white/10 rounded-lg p-4 bg-white/5 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-5 h-5 rounded-full bg-white/10" />
        <div className="h-4 w-40 bg-white/10 rounded" />
      </div>
    </div>
  );
}

function SkeletonBlock() {
  return (
    <div className="border border-white/10 rounded-lg bg-white/5 p-4 space-y-4 animate-pulse">
      <div className="flex justify-between items-center">
        <div className="flex gap-4">
          <div className="w-6 h-6 bg-white/10 rounded-full" />
          <div className="space-y-2">
            <div className="h-4 w-40 bg-white/10 rounded" />
            <div className="h-3 w-24 bg-white/10 rounded" />
          </div>
        </div>
        <div className="flex gap-2">
          <div className="w-16 h-8 bg-white/10 rounded" />
          <div className="w-16 h-8 bg-white/10 rounded" />
        </div>
      </div>
      <div className="h-20 w-full bg-white/10 rounded" />
    </div>
  );
}

/* ------------------------------------------------------------------
   MAIN COMPONENT
------------------------------------------------------------------ */

export default function AIOutputs({ chapterId }: AIOutputsProps) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<ChapterAIData | null>(null);

  const [activeView, setActiveView] = useState<AIOutputKey | null>(null);
  const [editKey, setEditKey] = useState<AIOutputKey | null>(null);
  const [editValue, setEditValue] = useState("");
  const [openMetaKey, setOpenMetaKey] = useState<AIOutputKey | null>(null);

  /* ------------------------------------------------------------------
     FETCH DATA
  ------------------------------------------------------------------ */

  async function fetchData() {
    setLoading(true);

    const { data: row } = await supabase
      .from("chapters")
      .select(
        "chapter_tree, teaching_plan, question_bank, summary, ai_keywords, ai_meta"
      )
      .eq("id", chapterId)
      .single();

    setData(row as ChapterAIData);
    setLoading(false);
  }

  useEffect(() => {
    fetchData();
  }, [chapterId]);

  const aiMeta = (data?.ai_meta || {}) as AIMeta;

  /* ------------------------------------------------------------------
     DELETE OUTPUT
  ------------------------------------------------------------------ */

  async function handleDelete(key: AIOutputKey) {
  if (!confirm("Delete this AI output permanently?")) return;

  console.log("👉 DELETE REQUEST:", {
    deleteKey: key,
    chapterId,
    currentData: data,
    aiMeta,
  });

  const newMeta = { ...aiMeta };
  delete newMeta[key];

  const { error, data: updatedRow } = await supabase
    .from("chapters")
    .update({
      [key]: null,
      ai_meta: newMeta,
    })
    .eq("id", chapterId)
    .select();

  console.log("👉 SUPABASE RESPONSE:", { error, updatedRow });

  if (error) {
    alert("Supabase error: " + error.message);
    return;
  }

  fetchData();
}


  /* ------------------------------------------------------------------
     SAVE EDIT
  ------------------------------------------------------------------ */

  async function saveEdit() {
    if (!editKey) return;

    const update: any = {};

    if (editKey === "chapter_tree") {
      try {
        update.chapter_tree = JSON.parse(editValue);
      } catch {
        alert("Invalid JSON");
        return;
      }
    } else {
      update[editKey] = editValue;
    }

    await supabase.from("chapters").update(update).eq("id", chapterId);

    setEditKey(null);
    fetchData();
  }

  /* ------------------------------------------------------------------
     OPEN REGENERATE
  ------------------------------------------------------------------ */

  /* ------------------------------------------------------------------
   OPEN REGENERATE  (UI key → DB key mapping)
------------------------------------------------------------------ */

function triggerRegenerate(key: AIOutputKey) {
  const purposeMap: Record<AIOutputKey, string> = {
    chapter_tree: "interactive_chapter_tree",
    teaching_plan: "teaching-plan",  // FIXED HERE
    question_bank: "questions",
    summary: "summary",
    ai_keywords: "mind-map",
  };

  window.dispatchEvent(
    new CustomEvent("openSendToAI", {
      detail: { purpose: purposeMap[key] },
    })
  );
}


  /* ------------------------------------------------------------------
     RENDER: LOADING SKELETON
  ------------------------------------------------------------------ */

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonHeader />
        {Array.from({ length: OUTPUT_BLOCKS.length }).map((_, i) => (
          <SkeletonBlock key={i} />
        ))}
      </div>
    );
  }

  if (!data) {
    return <div className="text-center text-gray-400 py-10">⚠️ No data</div>;
  }

  /* ------------------------------------------------------------------
     MAIN RENDER
  ------------------------------------------------------------------ */

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="border border-white/10 rounded-lg p-4 bg-white/5">
        <div className="flex items-center gap-3 text-lg font-semibold">
          <Brain className="w-5 h-5 text-blue-400" /> AI Generated Content
        </div>
      </div>

      {/* OUTPUT BLOCKS */}
      <div className="space-y-4">
        {OUTPUT_BLOCKS.map((item) => {
          const Icon = item.icon;
          const exists = Boolean(data[item.key]);
          const meta = aiMeta[item.key];

          return (
            <div key={item.key} className="border border-white/10 rounded-lg bg-white/5 p-4">
              <div className="flex justify-between items-center">
                <div className="flex gap-4">
                  <Icon className="w-6 h-6 text-blue-400" />

                  <div>
                    <div className="flex gap-2 items-center">
                      <span className="text-white font-semibold">{item.title}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-gray-300 uppercase">
                        {item.key}
                      </span>
                    </div>

                    <div className="text-xs text-gray-400">
                      {exists ? "Generated ✔" : "Not generated"}
                    </div>

                    {meta?.updated_at && (
                      <div className="text-[11px] text-gray-500">
                        ⏳ Last Updated: {safeDate(meta.updated_at)}
                      </div>
                    )}
                  </div>
                </div>

                {/* BUTTONS */}
                <div className="flex gap-2">
                  {exists && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => setActiveView(item.key)}>
                        <Eye className="w-4 h-4 mr-1" /> View
                      </Button>

                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditKey(item.key);
                          setEditValue(
                            typeof data[item.key] === "object"
                              ? JSON.stringify(data[item.key], null, 2)
                              : (data[item.key] as string) || ""
                          );
                        }}
                      >
                        <Pencil className="w-4 h-4 mr-1" /> Edit
                      </Button>

                      <Button size="sm" variant="destructive" onClick={() => handleDelete(item.key)}>
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </>
                  )}

                  <Button
                    size="sm"
                    className="bg-indigo-600"
                    onClick={() => triggerRegenerate(item.key)}
                  >
                    <RefreshCcw className="w-4 h-4 mr-1" /> Regenerate
                  </Button>
                </div>
              </div>

              {/* META DROPDOWN */}
              {meta && (
                <div className="border-t border-white/10 pt-2 mt-3">
                  <button
                    className="flex gap-1 text-xs text-gray-300 hover:text-white"
                    onClick={() => setOpenMetaKey((prev) => (prev === item.key ? null : item.key))}
                  >
                    {openMetaKey === item.key ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                    Metadata
                  </button>

                  {openMetaKey === item.key && (
                    <div className="text-xs mt-2 space-y-1 text-gray-200">
                      {meta.title && (
                        <div>
                          <span className="text-gray-400">Title: </span> {meta.title}
                        </div>
                      )}

                      {meta.model && (
                        <div>
                          <span className="text-gray-400">Model: </span> {meta.model}
                        </div>
                      )}

                      {meta.updated_at && (
                        <div>
                          <span className="text-gray-400">Updated: </span>{" "}
                          {safeDate(meta.updated_at)}
                        </div>
                      )}

                      {Array.isArray(meta.source_resources) && (
                        <ul className="list-disc list-inside space-y-0.5 mt-2">
                          {meta.source_resources.map((r, i) => (
                            <li key={i}>
                              <span className="text-gray-300">{r.title || "Untitled"}</span>
                              {r.type && (
                                <span className="text-[10px] ml-2 px-2 bg-white/10 rounded">
                                  {r.type}
                                </span>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ------------------------------------------------------------------
         VIEW MODAL
      ------------------------------------------------------------------ */}
      {activeView && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[#0D0D0D] w-full max-w-4xl rounded-xl border border-white/10 max-h-[85vh] overflow-hidden">
            <div className="flex justify-between p-4 border-b border-white/10">
              <div className="text-lg font-semibold">
                {OUTPUT_BLOCKS.find((o) => o.key === activeView)?.title}
              </div>
              <Button variant="outline" onClick={() => setActiveView(null)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            <ScrollArea className="h-[70vh] p-4 text-white">
              {OUTPUT_BLOCKS.find((o) => o.key === activeView)?.type === "json" ? (
                <InteractiveTreeViewer
                  tree={(() => {
                    const raw = data[activeView];

                    if (!raw) return null;

                    let parsed: any = raw;
                    if (typeof raw === "string") {
                      try {
                        parsed = JSON.parse(raw);
                      } catch {
                        return null;
                      }
                    }

                    const chapter =
                      parsed.chapter ||
                      parsed.chapter_title ||
                      parsed.title ||
                      "Chapter";

                    const topics =
                      parsed.tree ||
                      parsed.topics ||
                      parsed.nodes ||
                      parsed.sections ||
                      parsed.children ||
                      (Array.isArray(parsed) ? parsed : null);

                    if (!topics) return null;

                    return { chapter, children: topics };
                  })()}
                />
              ) : (
                <div className="prose prose-invert max-w-none">
                  <ReactMarkdown>{String(data[activeView] || "")}</ReactMarkdown>
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------
         EDIT MODAL
      ------------------------------------------------------------------ */}
      {editKey && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-[#0D0D0D] w-full max-w-3xl border border-white/10 rounded-xl p-4">
            <div className="flex justify-between items-center mb-2">
              <div className="text-lg font-semibold">Edit {editKey}</div>
              <Button variant="outline" onClick={() => setEditKey(null)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            <Textarea
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              className="min-h-[350px]"
            />

            <div className="flex justify-end gap-2 mt-4">
              <Button variant="outline" onClick={() => setEditKey(null)}>
                Cancel
              </Button>
              <Button onClick={saveEdit}>Save</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
