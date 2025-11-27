"use client";

import React, { useState } from "react";
import { X, UploadCloud, FileJson, AlertTriangle, CheckCircle } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

// Allowed node types
const VALID_TYPES = ["topic", "subtopic", "concept", "pointer", "chapter"];

export type ParsedNode = {
  id: string;
  title: string;
  node_type: string;
  summary?: string | null;
  short_explanation?: string | null;   // NEW
  contents?: any[];                    // NEW (concept_contents rows)
  children?: ParsedNode[];
};

export type FlatNode = {
  id: string;
  parent_id: string | null;
  title: string;
  node_type: string;
  summary: string | null;
  short_explanation: string | null;
  node_path: string;
  order_index: number;
  contents: any[];   // NEW
};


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
  onSave,
}: JsonUploadModalProps) {
  const [jsonText, setJsonText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [parsedTree, setParsedTree] = useState<ParsedNode[] | null>(null);
  const [flatNodes, setFlatNodes] = useState<FlatNode[] | null>(null);
  const [previewReady, setPreviewReady] = useState(false);

  if (!open) return null;

  /* --------------------------------------------------
   * 1. Read file upload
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
   * 2. Parse JSON + normalize nodes
   * -------------------------------------------------- */
  const parseJson = () => {
    setError(null);
    setParsedTree(null);
    setFlatNodes(null);


    try {
      console.log("RAW JSON TEXT:", jsonText);

      const cleaned = jsonText
       .replace(/\u2013|\u2014/g, "-")     // long dash → hyphen
       .replace(/\u2018|\u2019/g, "'")    // curly quotes → straight
       .replace(/\u201C|\u201D/g, '"')    // curly double quotes → straight
       .replace(/\u2192/g, "->");          // unicode arrow → normal arrow

      const data = JSON.parse(cleaned);


      if (!Array.isArray(data)) {
        setError("JSON must be an array of nodes.");
        return;
      }

      const normalized = data.map((node: any) => normalizeNode(node));
      setParsedTree(normalized);

      const flat = flatten(normalized);
      setFlatNodes(flat);

      setPreviewReady(true);
    } catch (err) {
      console.error(err);
      setError("Invalid JSON format.");
    }
  };

  /* --------------------------------------------------
   * 3. Normalize a single node (unknown type → concept)
   * -------------------------------------------------- */
  const normalizeNode = (node: any): ParsedNode => {
  const nodeType = VALID_TYPES.includes(node.node_type)
    ? node.node_type
    : "concept";

  return {
    id: crypto.randomUUID(),
    title: node.title || "Untitled Node",
    node_type: nodeType,
    summary: node.summary || null,
    short_explanation: node.short_explanation || null,
    contents: Array.isArray(node.contents) ? node.contents : [],  // NEW
    children: Array.isArray(node.children)
      ? node.children.map((child: any) => normalizeNode(child))
      : [],
  };
};


  /* --------------------------------------------------
   * 4. Flatten the nested tree → DB friendly flat format
   * -------------------------------------------------- */
  const flatten = (tree: ParsedNode[]): FlatNode[] => {
  const flat: FlatNode[] = [];

  const walk = (
    nodes: ParsedNode[],
    parent: string | null,
    parentPath: string
  ) => {
    nodes.forEach((node, index) => {
      const currentPath = parentPath
        ? `${parentPath}.${index + 1}`
        : `${index + 1}`;

      flat.push({
        id: node.id,
        parent_id: parent,
        title: node.title,
        node_type: node.node_type,
        summary: node.summary || "",
        short_explanation: node.short_explanation || "",
        node_path: currentPath,
        order_index: index + 1,
        contents: node.contents ?? [],  // NEW
      });

      if (node.children?.length) {
        walk(node.children, node.id, currentPath);
      }
    });
  };

  walk(tree, null, "");
  return flat;
};


  /* --------------------------------------------------
   * 5. Save parsed nodes to parent
   * -------------------------------------------------- */
  const handleSave = async () => {
  if (!flatNodes) return;

  const { data: treeInsert, error: treeError } = await supabase
    .from("chapter_tree")
    .insert(
      flatNodes.map((n) => ({
        id: n.id,
        chapter_id: chapterId,
        parent_id: n.parent_id,
        node_type: n.node_type,
        title: n.title,
        summary: n.summary,
        short_explanation: n.short_explanation,
        node_path: n.node_path,
        order_index: n.order_index,
      }))
    );

  if (treeError) {
    console.error("TREE INSERT FAILED:", treeError);
    alert("Error inserting chapter_tree");
    return;
  }

  // 2️⃣ Insert concept contents
  const conceptContentRows = flatNodes
    .filter((n) => n.node_type === "concept")
    .flatMap((concept) =>
      concept.contents.map((item, idx) => ({
        concept_id: concept.id,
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

  if (conceptContentRows.length > 0) {
    const { error: contentError } = await supabase
      .from("concept_contents")
      .insert(conceptContentRows);

    if (contentError) {
      console.error("CONTENT INSERT FAILED:", contentError);
      alert("Error inserting concept contents");
      return;
    }
  }

  alert("Tree + Contents inserted successfully!");
  onClose();
};



  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl w-full max-w-2xl shadow-xl p-6 relative">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-gray-400 hover:text-black"
        >
          <X size={20} />
        </button>

        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <FileJson size={20} className="text-blue-500" />
          Upload JSON – Build Chapter Tree
        </h2>

        {/* Upload area */}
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

        {/* Textarea */}
        <textarea
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          rows={10}
          className="w-full p-3 border rounded-md bg-white font-mono text-sm"
          placeholder={`Paste JSON here...

[
  {
    "title": "Topic A",
    "node_type": "topic",
    "children": [
      {
        "title": "Concept 1",
        "node_type": "concept"
      }
    ]
  }
]
`}
        />

        {/* Error box */}
        {error && (
          <div className="flex items-center mt-3 p-3 bg-red-50 border border-red-300 text-red-700 rounded-md text-sm">
            <AlertTriangle size={16} className="mr-2" />
            {error}
          </div>
        )}

        {/* Preview */}
        {previewReady && parsedTree && (
          <div className="mt-4 p-3 bg-green-50 border border-green-300 text-green-800 rounded-md text-sm flex items-center gap-2">
            <CheckCircle size={16} />
            JSON parsed successfully. Ready to save.
          </div>
        )}

        {/* Buttons */}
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
              flatNodes
                ? "bg-green-600 text-white hover:bg-green-700"
                : "bg-gray-300 text-gray-500 cursor-not-allowed"
            }`}
          >
            Save to Tree
          </button>
        </div>
      </div>
    </div>
  );
}
