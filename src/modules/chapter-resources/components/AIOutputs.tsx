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
} from "lucide-react";

import ReactMarkdown from "react-markdown";
import InteractiveTreeViewer from "@/modules/chapter-resources/components/InteractiveTreeViewer";
import { Textarea } from "@/components/ui/textarea";
import FormattedAIOutput from "@/modules/chapter-resources/components/FormattedAIOutput";



/* ------------------------------------------------------------------
   TYPES
------------------------------------------------------------------ */

type ChapterAIOutputRow = {
  id: string;
  chapter_id: string;
  output_type: string; // dynamic
  output_content: string | null;
  output_json: any | null;
  source_resources: any | null;
  model_used: string | null;
  version: string | null;
  created_at: string;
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
   ICON PICKER
------------------------------------------------------------------ */

function getIconForType(t: string) {
  const key = t.toLowerCase();

  if (key.includes("tree")) return FolderTree;
  if (key.includes("plan")) return FileText;
  if (key.includes("question")) return HelpCircle;
  if (key.includes("summary")) return AlignLeft;
  if (key.includes("keyword")) return Key;

  return FileText; // default
}

/* ------------------------------------------------------------------
   MAIN COMPONENT
------------------------------------------------------------------ */

export default function AIOutputs({ chapterId }: { chapterId: string }) {
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<ChapterAIOutputRow[]>([]);

  const [activeRow, setActiveRow] = useState<ChapterAIOutputRow | null>(null);
  const [editRow, setEditRow] = useState<ChapterAIOutputRow | null>(null);
  const [editValue, setEditValue] = useState("");

  /* FETCH DATA */
  async function fetchData() {
    const { data, error } = await supabase
      .from("chapter_ai_outputs")
      .select("*")
      .eq("chapter_id", chapterId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("❌ chapter_ai_outputs fetch error:", error);
    }

    setRows(data || []);
    setLoading(false);
  }

  useEffect(() => {
    fetchData();
  }, [chapterId]);

  /* DELETE OUTPUT */
  async function handleDelete(id: string) {
    if (!confirm("Delete this AI output?")) return;

    await supabase.from("chapter_ai_outputs").delete().eq("id", id);
    fetchData();
  }

  /* SAVE EDIT */
  async function saveEdit() {
    if (!editRow) return;

    const update: any = {};

    if (editRow.output_content && editRow.output_content.length > 0) {
      update.output_content = editValue;
    } else {
      try {
        update.output_json = JSON.parse(editValue);
      } catch {
        alert("Invalid JSON");
        return;
      }
    }

    const { error } = await supabase
      .from("chapter_ai_outputs")
      .update(update)
      .eq("id", editRow.id);

    if (error) {
      console.error("❌ update error:", error);
      alert("Failed to update");
    }

    setEditRow(null);
    fetchData();
  }

  /* REGENERATE USING SAME RESOURCES */
  function triggerRegenerate(row: ChapterAIOutputRow) {
    console.log("♻️ Regenerate clicked for row:", row.id);

    window.dispatchEvent(
      new CustomEvent("regenerateAIOutput", {
        detail: {
          purpose: row.output_type,
          sourceResources: row.source_resources || [],
          chapterId: row.chapter_id,
        },
      })
    );
  }

  /* LOADING */
  if (loading) {
    return (
      <div className="text-center text-gray-600 py-10">
        Loading AI outputs…
      </div>
    );
  }

  /* GROUP BY output_type */
  const grouped = rows.reduce((acc, row) => {
    if (!acc[row.output_type]) acc[row.output_type] = [];
    acc[row.output_type].push(row);
    return acc;
  }, {} as Record<string, ChapterAIOutputRow[]>);

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="border border-gray-300 rounded-lg p-4 bg-gray-50">
        <div className="flex items-center gap-3 text-lg font-semibold text-black">
          <Brain className="w-5 h-5 text-blue-600" /> AI Generated Content
        </div>
      </div>

      {/* GROUPS */}
      {Object.entries(grouped).map(([type, list]) => {
        const Icon = getIconForType(type);

        return (
          <div
            key={type}
            className="border border-gray-300 rounded-lg bg-gray-50 p-4"
          >
            {/* GROUP HEADER */}
            <div className="flex gap-4 items-center mb-3">
              <Icon className="w-6 h-6 text-blue-600" />
              <div>
                <div className="text-black font-semibold text-lg">
                  {type}
                </div>
                <div className="text-sm text-gray-700">
                  {list.length} version(s)
                </div>
              </div>
            </div>

            {/* TABLE OF VERSIONS */}
            <table className="min-w-full text-left border-collapse mt-3 ml-1">
              <thead>
                <tr className="border-b border-gray-300 bg-gray-100">
                  <th className="py-2 px-3 text-sm font-semibold text-black">
                    Version
                  </th>
                  <th className="py-2 px-3 text-sm font-semibold text-black">
                    Model
                  </th>
                  <th className="py-2 px-3 text-sm font-semibold text-black">
                    Created
                  </th>
                  <th className="py-2 px-3 text-sm font-semibold text-black">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {list.map((row, index) => (
                  <tr key={row.id} className="border-b border-gray-200">
                    <td className="py-2 px-3 text-gray-900">{index + 1}</td>

                    <td className="py-2 px-3 text-gray-900">
                      {row.model_used || "NA"}
                    </td>

                    <td className="py-2 px-3 text-gray-900">
                      {safeDate(row.created_at)}
                    </td>

                    <td className="py-2 px-3">
                      <div className="flex gap-2 flex-wrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setActiveRow(row)}
                        >
                          <Eye className="w-4 h-4 mr-1" /> View
                        </Button>

                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            setEditRow(row);
                            setEditValue(
                              row.output_content ||
                                (row.output_json
                                  ? JSON.stringify(row.output_json, null, 2)
                                  : "")
                            );
                          }}
                        >
                          <Pencil className="w-4 h-4 mr-1" /> Edit
                        </Button>

                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleDelete(row.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>

                        <Button
                          size="sm"
                          className="bg-indigo-600 text-white"
                          onClick={() => triggerRegenerate(row)}
                        >
                          <RefreshCcw className="w-4 h-4 mr-1" /> Regenerate
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      {/* VIEW MODAL */}
      {activeRow && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white w-full max-w-4xl rounded-xl border border-gray-300 max-h-[85vh] overflow-hidden">
            <div className="flex justify-between p-4 border-b border-gray-300">
              <div className="text-lg font-semibold">
                {activeRow.output_type}
              </div>
              <Button variant="outline" onClick={() => setActiveRow(null)}>
                <X className="w-4 h-4" />
              </Button>
            </div>

            <ScrollArea className="h-[70vh] p-4 text-black">
              {/* Markdown first */}
              import FormattedAIOutput from "@/components/content/FormattedAIOutput";

               ...

               {activeRow.output_content && (
              <FormattedAIOutput content={activeRow.output_content} />
               )}


              {/* JSON fallback */}
              {!activeRow.output_content && (
                <InteractiveTreeViewer
                  tree={{
                    chapter: activeRow.output_type,
                    children: activeRow.output_json || [],
                  }}
                />
              )}
            </ScrollArea>
          </div>
        </div>
      )}

      {/* EDIT MODAL - Improved */}
{editRow && (
  <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">

    <div className="bg-white w-full max-w-3xl rounded-xl shadow-xl border border-gray-300 flex flex-col max-h-[90vh]">

      {/* HEADER */}
      <div className="flex justify-between items-center p-4 border-b border-gray-300 bg-gray-100 rounded-t-xl">
        <h2 className="text-lg font-semibold text-black">
          Edit {editRow.output_type}
        </h2>
        <Button variant="outline" onClick={() => setEditRow(null)}>
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* BODY - scrollable */}
      <div className="p-4 overflow-y-auto" style={{ maxHeight: "70vh" }}>
        <Textarea
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          className="w-full min-h-[300px] max-h-[65vh] text-black bg-gray-50 border-gray-300"
        />
      </div>

      {/* FOOTER */}
      <div className="flex justify-end gap-3 p-4 border-t border-gray-300 bg-gray-100 rounded-b-xl">
        <Button variant="outline" onClick={() => setEditRow(null)}>
          Cancel
        </Button>
        <Button onClick={saveEdit} className="bg-indigo-600 text-white">
          Save
        </Button>
      </div>

    </div>
  </div>
)}

    </div>
  );
}
