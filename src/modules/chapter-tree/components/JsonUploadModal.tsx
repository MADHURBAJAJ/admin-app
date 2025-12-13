"use client";

import React, { useState } from "react";
import { X, UploadCloud, FileJson, AlertTriangle, CheckCircle } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

// Allowed node types
const VALID_TYPES = ["topic", "subtopic", "concept", "pointer", "chapter"];

// --------------------------------------------------
// Helper: Extract JSON from AI output / markdown
// --------------------------------------------------
function extractJsonFromText(text: string): any | null {
  try {
    const cleaned = text
      .replace(/\u2013|\u2014/g, "-")
      .replace(/\u2018|\u2019/g, "'")
      .replace(/\u201C|\u201D/g, '"')
      .replace(/\u2192/g, "->");

    // Look for fenced ```json blocks
    const jsonFence = cleaned.match(/```json([\s\S]*?)```/i);
    if (jsonFence) return JSON.parse(jsonFence[1].trim());

    // Look for generic ``` blocks
    const anyFence = cleaned.match(/```([\s\S]*?)```/);
    if (anyFence) return JSON.parse(anyFence[1].trim());

    // Look for explicit [ ... ] array
    const firstBracket = cleaned.indexOf("[");
    const lastBracket = cleaned.lastIndexOf("]");
    if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
      const maybeJson = cleaned.slice(firstBracket, lastBracket + 1).trim();
      return JSON.parse(maybeJson);
    }

    // Otherwise treat entire text as JSON
    return JSON.parse(cleaned.trim());
  } catch (err) {
    console.error("extractJsonFromText failed:", err);
    return null;
  }
}

// --------------------------------------------------
// Types
// --------------------------------------------------
export type ParsedNode = {
  id: string;
  title: string;
  node_type: string;
  summary?: string | null;
  short_explanation?: string | null;
  explanation?: string | null;
  contents?: any[];
  children?: ParsedNode[];
};

export type FlatNode = {
  id: string;
  parent_id: string | null;
  title: string;
  node_type: string;
  summary: string | null;
  short_explanation: string | null;
  explanation: string | null;
  node_path: string;
  order_index: number;
  contents: any[];
};

// --------------------------------------------------
// Component
// --------------------------------------------------
interface JsonUploadModalProps {
  open: boolean;
  onClose: () => void;
  chapterId: string;
  onSave: (nodes: FlatNode[]) => void;
}

export default function JsonUploadModal({
  open,
  onClose,
  chapterId,
}: JsonUploadModalProps) {
  const [jsonText, setJsonText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [parsedTree, setParsedTree] = useState<ParsedNode[] | null>(null);
  const [flatNodes, setFlatNodes] = useState<FlatNode[] | null>(null);
  const [previewReady, setPreviewReady] = useState(false);

  if (!open) return null;

  /* --------------------------------------------------
   * File upload
   * -------------------------------------------------- */
  const handleFileUpload = async (file: File) => {
    try {
      const text = await file.text();
      setJsonText(text);
    } catch {
      setError("Failed to read file.");
    }
  };

  /* --------------------------------------------------
   * Parse JSON + normalize nodes
   * -------------------------------------------------- */
  const parseJson = async () => {
    setError(null);
    setParsedTree(null);
    setFlatNodes(null);

    try {
      let data = extractJsonFromText(jsonText);

      if (!data) {
        setError("No valid JSON found. Paste a JSON object or array.");
        return;
      }

      // ⭐ NEW: Accept single object OR array
      const dataArray = Array.isArray(data) ? data : [data];

      // Normalize → ParsedNode[]
      const normalized = dataArray.map((n: any) => normalizeNode(n));
      setParsedTree(normalized);

      // Fetch existing root count for node offset
      const { data: existingRoots } = await supabase
        .from("chapter_tree")
        .select("id")
        .eq("chapter_id", chapterId)
        .is("parent_id", null);

      const rootCount = existingRoots?.length ?? 0;

      // Flatten
      const flat = flatten(normalized, rootCount);
      setFlatNodes(flat);

      setPreviewReady(true);
    } catch (err) {
      console.error(err);
      setError("Invalid JSON. Could not parse AI output.");
    }
  };

  /* --------------------------------------------------
   * Normalize each node
   * -------------------------------------------------- */
  const normalizeNode = (node: any): ParsedNode => {
    const rawType = node.node_type || node.type;
    const nodeType = VALID_TYPES.includes(rawType) ? rawType : "concept";

    return {
      id: crypto.randomUUID(),
      title: node.title || "Untitled Node",
      node_type: nodeType,
      summary: node.summary || null,
      short_explanation: node.short_explanation || null,
      explanation: node.explanation || null,
      contents: Array.isArray(node.contents) ? node.contents : [],
      children: Array.isArray(node.children)
        ? node.children.map((c: any) => normalizeNode(c))
        : [],
    };
  };

  /* --------------------------------------------------
   * Flatten tree for DB insertion
   * -------------------------------------------------- */
  const flatten = (tree: ParsedNode[], startIndex: number = 0): FlatNode[] => {
    const flat: FlatNode[] = [];

    const walk = (
      nodes: ParsedNode[],
      parent: string | null,
      parentPath: string,
      rootOffset: number
    ) => {
      nodes.forEach((node, index) => {
        const rootIndex = parent ? index + 1 : rootOffset + index + 1;
        const currentPath = parent
          ? `${parentPath}.${index + 1}`
          : `${rootIndex}`;

        flat.push({
          id: node.id,
          parent_id: parent,
          title: node.title,
          node_type: node.node_type,
          summary: node.summary || "",
          short_explanation: node.short_explanation || "",
          explanation: node.explanation || "",
          node_path: currentPath,
          order_index: rootIndex,
          contents: node.contents ?? [],
        });

        if (node.children?.length) {
          walk(node.children, node.id, currentPath, 0);
        }
      });
    };

    walk(tree, null, "", startIndex);
    return flat;
  };

  /* --------------------------------------------------
   * Save all nodes
   * -------------------------------------------------- */
  const handleSave = async () => {
    if (!flatNodes) return;

    const { data: existingMax } = await supabase
      .from("chapter_tree")
      .select("order_index")
      .eq("chapter_id", chapterId)
      .order("order_index", { ascending: false })
      .limit(1)
      .single();

    const maxOrder = existingMax?.order_index ?? 0;

    const adjustedNodes = flatNodes.map((n) => ({
      id: n.id,
      chapter_id: chapterId,
      parent_id: n.parent_id,
      node_type: n.node_type,
      title: n.title,
      summary: n.summary,
      short_explanation: n.short_explanation,
      explanation: n.explanation,
      node_path: n.node_path,
      order_index: maxOrder + n.order_index,
    }));

    const { error: treeError } = await supabase
      .from("chapter_tree")
      .insert(adjustedNodes);

    if (treeError) {
      console.error("TREE INSERT FAILED:", treeError);
      alert("Error inserting chapter_tree");
      return;
    }

    // Insert concept contents
    const conceptRows = flatNodes
      .filter((n) => n.node_type === "concept")
      .flatMap((c) =>
        c.contents.map((item, idx) => ({
          concept_id: c.id,
          content_type: item.content_type ?? "example",
          question: item.question ?? "",
          mcq_options: item.mcq_options ?? null,
          final_answer: item.final_answer ?? null,
          full_solution: item.full_solution ?? null,
          solution_steps: item.solution_steps ?? null,
          hints: item.hints ?? null,
          difficulty: item.difficulty ?? 1,
          source: item.source ?? null,
          exam_year: item.exam_year ?? null,
          exam_attempt: item.exam_attempt ?? null,
          order_index: idx + 1,
          tags: item.tags ?? null,
        }))
      );

    if (conceptRows.length > 0) {
      const { error: contentError } = await supabase
        .from("concept_contents")
        .insert(conceptRows);

      if (contentError) {
        console.error("CONTENT INSERT FAILED:", contentError);
        alert("Error inserting concept contents");
        return;
      }
    }

    alert("Tree + Contents inserted successfully!");
    onClose();
  };

  /* --------------------------------------------------
   * UI
   * -------------------------------------------------- */
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl w-full max-w-2xl shadow-xl p-6 relative">
        <button onClick={onClose} className="absolute right-4 top-4 text-gray-400 hover:text-black">
          <X size={20} />
        </button>

        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <FileJson size={20} className="text-blue-500" />
          Upload JSON – Build Chapter Tree
        </h2>

        <div className="border border-gray-300 rounded-lg p-4 bg-gray-50 mb-3">
          <label className="flex flex-col items-center justify-center cursor-pointer">
            <UploadCloud size={32} className="text-gray-500" />
            <p className="text-xs mt-1">Upload JSON file</p>
            <input
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
            />
          </label>
        </div>

        <textarea
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          rows={10}
          className="w-full p-3 border rounded-md bg-white font-mono text-sm"
          placeholder={`Paste JSON here...`}
        />

        {error && (
          <div className="flex items-center mt-3 p-3 bg-red-50 border border-red-300 text-red-700 rounded-md text-sm">
            <AlertTriangle size={16} className="mr-2" />
            {error}
          </div>
        )}

        {previewReady && parsedTree && (
          <div className="mt-4 p-3 bg-green-50 border border-green-300 text-green-800 rounded-md text-sm flex items-center gap-2">
            <CheckCircle size={16} />
            JSON parsed successfully. Ready to save.
          </div>
        )}

        <div className="mt-5 flex justify-end gap-3">
          <button
            onClick={parseJson}
            className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 text-sm"
          >
            Preview Tree
          </button>

          <button
            onClick={handleSave}
            disabled={!flatNodes}
            className={`px-4 py-2 rounded-md text-sm ${
              flatNodes ? "bg-green-600 text-white hover:bg-green-700" : "bg-gray-300 text-gray-500 cursor-not-allowed"
            }`}
          >
            Save to Tree
          </button>
        </div>
      </div>
    </div>
  );
}
