"use client";

import { useState, useEffect } from "react";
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

export default function AIOutputs({ chapterId }: { chapterId: string }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [activeView, setActiveView] = useState<string | null>(null);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>("");
  const [openMetaKey, setOpenMetaKey] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from("chapters")
      .select(
        "chapter_tree, teaching_plan, question_bank, summary, ai_keywords, ai_meta"
      )
      .eq("id", chapterId)
      .single();

    if (error) {
      console.error("❌ Error loading AI outputs:", error);
    }

    setData(data || {});
    setLoading(false);
  };

  useEffect(() => {
    if (chapterId) fetchData();
  }, [chapterId]);

  const outputs = [
    {
      key: "chapter_tree",
      title: "Interactive Chapter Tree",
      type: "json" as const,
      icon: FolderTree,
    },
    {
      key: "teaching_plan",
      title: "Teaching Module",
      type: "markdown" as const,
      icon: FileText,
    },
    {
      key: "question_bank",
      title: "Question Bank",
      type: "markdown" as const,
      icon: HelpCircle,
    },
    {
      key: "summary",
      title: "Revision Summary",
      type: "markdown" as const,
      icon: AlignLeft,
    },
    {
      key: "ai_keywords",
      title: "Keyword List",
      type: "markdown" as const,
      icon: Key,
    },
  ];

  /* ---------------- DELETE ---------------- */
  const handleDelete = async (key: string) => {
    if (!confirm("Delete this AI output permanently?")) return;

    const update: any = {};
    update[key] = null;

    // Also clear meta for this key if present
    const existingMeta = data?.ai_meta || {};
    const { [key]: _, ...restMeta } = existingMeta || {};
    update.ai_meta = restMeta;

    await supabase.from("chapters").update(update).eq("id", chapterId);
    fetchData();
  };

  /* ---------------- SAVE EDIT ---------------- */
  const saveEdit = async () => {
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
  };

  /* ---------------- REGENERATE VIA AI BUTTON ---------------- */
  const triggerRegenerate = (key: string) => {
    window.dispatchEvent(
      new CustomEvent("openSendToAI", {
        detail: { purpose: key },
      })
    );
  };

  if (loading)
    return (
      <div className="py-10 text-center text-gray-400">Loading…</div>
    );

  const aiMeta = data?.ai_meta || {};

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="border border-white/10 rounded-lg p-4 bg-white/5 backdrop-blur">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <Brain className="w-5 h-5 text-blue-400" /> AI Generated Content
        </div>
      </div>

      {/* ROW LIST */}
      <div className="space-y-4">
        {outputs.map((item) => {
          const exists = data?.[item.key];
          const Icon = item.icon;
          const meta = aiMeta?.[item.key];

          return (
            <div
              key={item.key}
              className="w-full border border-white/10 rounded-lg bg-white/5 backdrop-blur p-4 flex flex-col gap-3"
            >
              {/* TOP ROW: ICON + TITLES + STATUS + ACTIONS */}
              <div className="flex items-center justify-between gap-4">
                {/* LEFT SIDE */}
                <div className="flex items-center gap-4">
                  <Icon className="w-6 h-6 text-blue-400" />

                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-white font-semibold">
                        {item.title}
                      </span>

                      {/* content key label */}
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-gray-300 uppercase tracking-wide">
                        {item.key}
                      </span>

                      {/* meta title (from ai_meta) */}
                      {meta?.title && (
                        <span className="text-xs text-gray-300 italic">
                          {meta.title}
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-gray-400 mt-1">
                      {exists ? "Generated ✔" : "Not Generated"}
                    </div>
                  </div>
                </div>

                {/* RIGHT SIDE BUTTONS */}
                <div className="flex items-center gap-2">
                  {exists && (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setActiveView(item.key)}
                      >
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
                              : data[item.key] || ""
                          );
                        }}
                      >
                        <Pencil className="w-4 h-4 mr-1" /> Edit
                      </Button>

                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleDelete(item.key)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </>
                  )}

                  <Button
                    size="sm"
                    variant="default"
                    className="bg-indigo-600"
                    onClick={() => triggerRegenerate(item.key)}
                  >
                    <RefreshCcw className="w-4 h-4 mr-1" /> Regenerate
                  </Button>
                </div>
              </div>

              {/* META TOGGLE + CONTENT */}
              {meta && (
                <div className="border-t border-white/10 pt-2 mt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setOpenMetaKey((prev) =>
                        prev === item.key ? null : item.key
                      )
                    }
                    className="flex items-center gap-1 text-xs text-gray-300 hover:text-white"
                  >
                    {openMetaKey === item.key ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                    <span>Metadata</span>
                  </button>

                  {openMetaKey === item.key && (
                    <div className="mt-2 text-xs text-gray-200 space-y-1">
                      {meta.title && (
                        <div>
                          <span className="text-gray-400">Title: </span>
                          <span>{meta.title}</span>
                        </div>
                      )}
                      {meta.updated_at && (
                        <div>
                          <span className="text-gray-400">Updated: </span>
                          <span>{meta.updated_at}</span>
                        </div>
                      )}
                      {meta.model && (
                        <div>
                          <span className="text-gray-400">Model: </span>
                          <span>{meta.model}</span>
                        </div>
                      )}
                      {meta.source_resources && Array.isArray(meta.source_resources) && (
                        <div className="mt-1">
                          <span className="text-gray-400">Source resources:</span>
                          <ul className="list-disc list-inside mt-1 space-y-0.5">
                            {meta.source_resources.map((r: any, idx: number) => (
                              <li key={idx}>
                                <span className="text-gray-300">
                                  {r.title || "Untitled"}
                                </span>
                                {r.type && (
                                  <span className="text-[10px] ml-1 px-1.5 py-0.5 rounded bg-white/10 text-gray-400 uppercase">
                                    {r.type}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* VIEW MODAL */}
      {activeView && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur flex items-center justify-center z-50 p-4">
          <div className="bg-[#0D0D0D] w-full max-w-4xl border border-white/10 rounded-xl max-h-[85vh] overflow-hidden">
            <div className="flex justify-between p-4 border-b border-white/10">
              <div className="text-white font-semibold">
                {outputs.find((o) => o.key === activeView)?.title}
              </div>
              <Button variant="outline" onClick={() => setActiveView(null)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            <ScrollArea className="h-[70vh] p-4 text-white">
              {outputs.find((o) => o.key === activeView)?.type === "json" ? (
                <InteractiveTreeViewer
  tree={(() => {
  const raw = data[activeView];
  console.log("🟠 RAW VALUE:", raw);

  let parsed;

  // 1) Parse if string
  try {
    parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch (e) {
    console.error("❌ JSON parse failed:", e);
    return null;
  }

  console.log("🟢 PARSED TREE:", parsed);

  // 2) UNIVERSAL NORMALIZER
  let chapterName =
    parsed.chapter_title ||
    parsed.chapter ||
    parsed.title ||
    "Chapter";

  let topicsArray =
    parsed.tree ||
    parsed.topics ||
    parsed.nodes ||
    parsed.sections ||
    parsed.children ||
    null;

  // 3) If AI output is a flat array like: [ {id..}, {id..} ]
  if (!topicsArray && Array.isArray(parsed)) {
    topicsArray = parsed;
  }

  // 4) If still no topics found → viewer will show empty
  if (!topicsArray) {
    console.warn("⚠️ Unable to detect topics array in AI output.");
    console.log("🔍 Parsed Object:", parsed);
    return null;
  }

  const normalized = {
    chapter: chapterName,
    topics: topicsArray
  };

  console.log("🌳 NORMALIZED TREE PASSED:", normalized);
  return normalized;
})()}

/>


              ) : (
                <div className="prose prose-invert max-w-none">
                  <ReactMarkdown>{data[activeView]}</ReactMarkdown>
                </div>
              )}
            </ScrollArea>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editKey && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur flex items-center justify-center z-50 p-4">
          <div className="bg-[#0D0D0D] w-full max-w-3xl border border-white/10 rounded-xl p-4 space-y-4">
            <div className="flex justify-between items-center mb-2">
              <div className="text-white font-semibold">Edit {editKey}</div>
              <Button variant="outline" onClick={() => setEditKey(null)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            <Textarea
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              className="min-h-[350px] text-sm"
            />

            <div className="flex justify-end gap-2">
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
