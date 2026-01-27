"use client";

import { useEffect, useState, useMemo } from "react";
import { supabase } from "@/lib/supabaseClient";
import {
  ChevronRight,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  Trash2,
  Plus,
  Loader2,
  TypeIcon as Type,
} from "lucide-react";

import JsonUploadModal from "@/modules/chapter-tree/components/JsonUploadModal";
import { toast } from "sonner";
import Link from "next/link";
import { BookOpen } from "lucide-react";
import { Home, List } from "lucide-react";
import Breadcrumbs from "@/components/ui/Breadcrumbs";
import type { FlatNode } from "@/modules/chapter-tree/components/JsonUploadModal";




type NodeType = "topic" | "subtopic" | "concept";

export type TreeNode = {
  id: string;
  chapter_id: string;
  parent_id: string | null;
  node_type: NodeType;
  title: string;
  summary: string;
  short_explanation: string | null;
  node_path: string;
  order_index: number;
};

interface TreeEditorProps {
  chapterId: string;
  chapterName?: string;
  subjectId?: string;
  paperId?: string;
}

export default function TreeEditor({ chapterId, chapterName, subjectId, paperId }: TreeEditorProps) {
  const [nodes, setNodes] = useState<TreeNode[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingOrder, setSavingOrder] = useState(false);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [editShortExplanation, setEditShortExplanation] = useState("");
  const [editNodeType, setEditNodeType] = useState<NodeType>("topic");

  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [subjectName, setSubjectName] = useState<string>("");
  const [creating, setCreating] = useState(false);


  /* -------------------- Load Data -------------------- */
  useEffect(() => {
  const loadSubjectName = async () => {
    if (!subjectId) return;
    const { data } = await supabase
      .from("subjects")
      .select("subject_name")
      .eq("id", subjectId)
      .single();

    if (data) setSubjectName(data.subject_name);
  };

  loadSubjectName();
}, [subjectId]);

  useEffect(() => {
    const loadTree = async () => {
      setLoading(true);

      const { data, error } = await supabase
        .from("chapter_tree")
        .select("*")
        .eq("chapter_id", chapterId)
        .order("node_path", { ascending: true });

      if (error) {
        console.error("Error loading chapter_tree:", error);
        setLoading(false);
        return;
      }

      const normalized = data?.map((row: any) => ({
        id: row.id,
        chapter_id: row.chapter_id,
        parent_id: row.parent_id,
        node_type: row.node_type,
        title: row.title,
        summary: row.summary ?? "",
        short_explanation: row.short_explanation ?? "",
        node_path: row.node_path,
        order_index: row.order_index,
      })) as TreeNode[];

      setNodes(normalized);
      setLoading(false);
    };

    if (chapterId) loadTree();
  }, [chapterId]);

  const sortedNodes = useMemo(() => {
    return [...nodes].sort((a, b) => a.node_path.localeCompare(b.node_path));
  }, [nodes]);

  /* -------------------- Helpers -------------------- */

  const computeChildPath = (parentPath: string, children: TreeNode[]) => {
    const lastChild = children
      .map((n) => Number(n.node_path.split(".").pop()))
      .reduce((a, b) => Math.max(a, b), 0);

    return `${parentPath}.${lastChild + 1}`;
  };

  const computeRootPath = (all: TreeNode[]) => {
    const roots = all.filter((n) => n.parent_id === null);
    const lastIndex = roots
      .map((n) => Number(n.node_path))
      .reduce((a, b) => Math.max(a, b), 0);

    return String(lastIndex + 1);
  };

  const getChildren = (id: string) =>
    nodes.filter((n) => n.parent_id === id);

  const updateNodePathRecursive = (
    updatedNodes: TreeNode[],
    nodeId: string
  ) => {
    const node = updatedNodes.find((n) => n.id === nodeId);
    if (!node) return updatedNodes;

    const children = updatedNodes.filter((n) => n.parent_id === nodeId);

    children.forEach((child, idx) => {
      const newPath = `${node.node_path}.${idx + 1}`;
      child.node_path = newPath;

      updatedNodes = updateNodePathRecursive(updatedNodes, child.id);
    });

    return updatedNodes;
  };

  /* -------------------- Add Node -------------------- */
  const addNode = async (node_type: NodeType) => {
    const id = crypto.randomUUID();

    let node_path = "";
    if (node_type === "topic") {
      node_path = computeRootPath(nodes);
    } else {
      // if adding subtopic/concept at root (rare), still add as root
      node_path = computeRootPath(nodes);
    }

    const newNode: TreeNode = {
      id,
      chapter_id: chapterId,
      parent_id: null,
      node_type,
      title: node_type === "topic" ? "New Topic" : node_type === "subtopic" ? "New Subtopic" : "New Concept",
      summary: "",
      short_explanation: null,
      node_path,
      order_index: Number(node_path.split(".").pop()),
    };

    // Mark creation in-progress so ChapterList can display a spinner.
    try {
      if (node_type === "topic" && typeof window !== "undefined") {
        localStorage.setItem("chapter_tree_creating", chapterId);
      }
    } catch (err) {
      /* ignore localStorage errors */
    }

    setCreating(true);
    const { error } = await supabase.from("chapter_tree").insert(newNode);
    setCreating(false);

    if (error) {
      console.error("Error inserting node:", error);
      try {
        if (typeof window !== "undefined")
          localStorage.removeItem("chapter_tree_creating");
      } catch (e) {}
      toast.error("Failed to create node");
      return;
    }

    // creation succeeded: mark created and clear in-progress
    try {
      if (typeof window !== "undefined") {
        localStorage.removeItem("chapter_tree_creating");
        localStorage.setItem("chapter_tree_created", chapterId);
      }
    } catch (e) {}

    setNodes((prev) => [...prev, newNode]);
    toast.success("Node created");
  };

  /* -------------------- Edit Node -------------------- */
  const startEdit = (node: TreeNode) => {
    setEditingId(node.id);
    setEditTitle(node.title);
    setEditSummary(node.summary);
    setEditShortExplanation(node.short_explanation ?? "");
    setEditNodeType(node.node_type); // Include node_type in editing state
  };

  const saveEdit = async (id: string) => {
    const { error } = await supabase
      .from("chapter_tree")
      .update({
        title: editTitle,
        summary: editSummary,
        short_explanation: editShortExplanation,
        node_type: editNodeType, // Save updated node_type
      })
      .eq("id", id);

    if (error) {
      console.error("Error saving node:", error);
      return;
    }

    setNodes((prev) =>
      prev.map((n) =>
        n.id === id
          ? {
              ...n,
              title: editTitle,
              summary: editSummary,
              short_explanation: editShortExplanation,
              node_type: editNodeType, // Update node_type in state
            }
          : n
      )
    );
    setEditingId(null);
  };

  /* -------------------- Delete Node + Descendants -------------------- */
  const deleteNode = async (id: string) => {
    if (!confirm("Delete this node and all its children?")) return;

    const { error } = await supabase.from("chapter_tree").delete().eq("id", id);
    if (error) {
      console.error("Error deleting:", error);
      return;
    }

    setNodes((prev) => prev.filter((n) => n.id !== id && n.parent_id !== id));
  };

  /* -------------------- Indent / Unindent -------------------- */
  const indentNode = async (id: string) => {
    const index = sortedNodes.findIndex((n) => n.id === id);
    if (index <= 0) return;

    const node = sortedNodes[index];
    const prev = sortedNodes[index - 1];

    const children = getChildren(prev.id);
    const newPath = computeChildPath(prev.node_path, children);

    const updatedNode = { ...node, parent_id: prev.id, node_path: newPath };

    let updatedNodes = nodes.map((n) =>
      n.id === id ? updatedNode : n
    );
    updatedNodes = updateNodePathRecursive(updatedNodes, id);

    setNodes(updatedNodes);

    const { error } = await supabase
      .from("chapter_tree")
      .update({ parent_id: prev.id, node_path: newPath })
      .eq("id", id);

    if (error) console.error("Indent error:", error);
  };

  const unindentNode = async (id: string) => {
    const node = nodes.find((n) => n.id === id);
    if (!node || !node.parent_id) return;

    const parent = nodes.find((n) => n.id === node.parent_id);
    if (!parent) return;

    const grandparentId = parent.parent_id;

    const newPath =
      grandparentId === null
        ? computeRootPath(nodes)
        : computeChildPath(
            nodes.find((n) => n.id === grandparentId)!.node_path,
            nodes.filter((n) => n.parent_id === grandparentId)
          );

    const updatedNode = { ...node, parent_id: grandparentId, node_path: newPath };

    let updatedNodes = nodes.map((n) =>
      n.id === id ? updatedNode : n
    );
    updatedNodes = updateNodePathRecursive(updatedNodes, id);

    setNodes(updatedNodes);

    await supabase
      .from("chapter_tree")
      .update({ parent_id: grandparentId, node_path: newPath })
      .eq("id", id);
  };

  /* -------------------- Drag Reorder (Siblings Only) -------------------- */
  const onDragStart = (e: any, id: string) => {
    setDraggingId(id);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (e: any, targetId: string) => {
    e.preventDefault();
    if (!draggingId || draggingId === targetId) return;

    const dragged = nodes.find((n) => n.id === draggingId);
    const target = nodes.find((n) => n.id === targetId);
    if (!dragged || !target) return;

    if (dragged.parent_id !== target.parent_id) return; // only sibling reorder

    const siblings = sortedNodes.filter((n) => n.parent_id === dragged.parent_id);

    const newOrder = [...siblings];
    const draggedIndex = newOrder.findIndex((n) => n.id === dragged.id);
    const targetIndex = newOrder.findIndex((n) => n.id === target.id);

    newOrder.splice(draggedIndex, 1);
    newOrder.splice(targetIndex, 0, dragged);

    const updated = nodes.map((n) => {
      const newIdx = newOrder.findIndex((s) => s.id === n.id);
      if (newIdx !== -1) {
        const newPathBase = n.parent_id
          ? nodes.find((x) => x.id === n.parent_id)!.node_path
          : "";
        const newPath = n.parent_id
          ? `${newPathBase}.${newIdx + 1}`
          : `${newIdx + 1}`;

        return { ...n, order_index: newIdx + 1, node_path: newPath };
      }
      return n;
    });

    setNodes(updated);
  };

  const onDragEnd = async () => {
    if (!draggingId) return;

    setSavingOrder(true);
    const updates = nodes.map((n) => ({
      id: n.id,
      order_index: n.order_index,
      node_path: n.node_path,
    }));

    for (const u of updates) {
      await supabase
        .from("chapter_tree")
        .update({ order_index: u.order_index, node_path: u.node_path })
        .eq("id", u.id);
    }

    setSavingOrder(false);
    setDraggingId(null);
  };

  const clearEntireTree = async () => {
    if (!confirm("Are you sure? This will delete ALL topics, subtopics, and concepts in this chapter.")) {
      return;
    }

    try {
      // Mark all mappings referencing any deleted node as orphaned
      const nodeIds = nodes.map((n) => n.id);
      const { error: orphanError } = await supabase
        .from("pyp_question_mappings")
        .update({ orphaned: true })
        .or(
          [
            `chapter_tree_topic_id.in.(${nodeIds.join(",")})`,
            `chapter_tree_subtopic_id.in.(${nodeIds.join(",")})`,
            `chapter_tree_concept_id.in.(${nodeIds.join(",")})`
          ].join(",")
        );

      if (orphanError) {
        console.error("Failed to mark mappings as orphaned:", orphanError);
        alert("Failed to mark related mappings as orphaned.");
        return;
      }

      // Delete the chapter tree
      const { error } = await supabase
        .from("chapter_tree")
        .delete()
        .eq("chapter_id", chapterId);

      if (error) {
        console.error("Clear tree error:", error);
        alert("Failed to clear tree.");
        return;
      }

      setNodes([]);
      alert("Tree cleared successfully. Related mappings have been marked as orphaned. Please review and remap.");
    } catch (err) {
      console.error("Unexpected error during tree deletion:", err);
      alert("An unexpected error occurred.");
    }
  };

const buildNodeText = (node: TreeNode, level = 0): string => {
  const indent = "  ".repeat(level);

  let text = `${indent}- ${node.node_type.toUpperCase()}: ${node.title}\n`;

  if (node.summary)
    text += `${indent}  Summary: ${node.summary}\n`;

  if (node.short_explanation)
    text += `${indent}  Explanation: ${node.short_explanation}\n`;

  const children = sortedNodes.filter((n) => n.parent_id === node.id);
  children.forEach((child) => {
    text += buildNodeText(child, level + 1);
  });

  return text;
};
const buildFullTreeText = (): string => {
  const roots = sortedNodes.filter((n) => n.parent_id === null);
  let text = `CHAPTER: ${chapterName}\n\n`;

  roots.forEach((root) => {
    text += buildNodeText(root);
    text += "\n";
  });

  return text;
};



  /* -------------------- Render Tree -------------------- */
  const renderNodes = (parentId: string | null, level = 0) => {
    return sortedNodes
      .filter((n) => n.parent_id === parentId)
      .map((n) => {
        const children = sortedNodes.filter((c) => c.parent_id === n.id);
        const isCollapsed = collapsed[n.id];
        const isEditing = editingId === n.id;

        const typeColor =
          n.node_type === "topic"
            ? "bg-blue-100 text-blue-700"
            : n.node_type === "subtopic"
            ? "bg-purple-100 text-purple-700"
            : "bg-emerald-100 text-emerald-700";

        return (
          <div key={n.id}>
            <li
              draggable={!isEditing}
              onDragStart={(e) => onDragStart(e, n.id)}
              onDragOver={(e) => onDragOver(e, n.id)}
              onDragEnd={onDragEnd}
              className={[
                "relative flex flex-col gap-2 border rounded p-2 bg-white transition-all duration-150",
                draggingId === n.id ? "ring-2 ring-purple-500 bg-purple-50" : "",
              ].join(" ")}
              style={{ marginLeft: `${level * 24}px` }}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-2">
                  {children.length > 0 && (
                    <button
                      onClick={() =>
                        setCollapsed((p) => ({ ...p, [n.id]: !p[n.id] }))
                      }
                      className="text-gray-500 hover:text-black mt-1"
                    >
                      {isCollapsed ? (
                        <ChevronRight size={16} />
                      ) : (
                        <ChevronDown size={16} />
                      )}
                    </button>
                  )}

                  <div>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full ${typeColor}`}
                    >
                      <Type size={10} />
                      {n.node_type}
                    </span>

                    {isEditing ? (
                      <input
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="border p-1 rounded text-sm w-full mt-1"
                      />
                    ) : (
                      <p className="font-medium text-sm mt-1">{n.title}</p>
                    )}

                    {/* SUMMARY */}
                    {isEditing ? (
                      <textarea
                        value={editSummary}
                        onChange={(e) => setEditSummary(e.target.value)}
                        className="border p-1 rounded text-xs w-full mt-1"
                        rows={2}
                        placeholder="Short summary"
                      />
                    ) : (
                      n.summary && (
                        <p className="text-xs text-gray-500">{n.summary}</p>
                      )
                    )}

                    {/* SHORT EXPLANATION (only for topic/subtopic) */}
                    {n.node_type !== "concept" && (
                      <>
                        {isEditing ? (
                          <textarea
                            value={editShortExplanation}
                            onChange={(e) =>
                              setEditShortExplanation(e.target.value)
                            }
                            className="border p-1 rounded text-xs w-full mt-1"
                            rows={3}
                            placeholder="Short explanation for topic/subtopic"
                          />
                        ) : (
                          n.short_explanation && (
                            <p className="text-xs text-gray-500 mt-1">
                              {n.short_explanation}
                            </p>
                          )
                        )}
                      </>
                    )}

                    {/* NODE TYPE DROPDOWN */}
                    {isEditing ? (
                      <select
                        value={editNodeType}
                        onChange={(e) =>
                          setEditNodeType(e.target.value as NodeType)
                        }
                        className="border p-1 rounded text-sm w-full mt-1"
                      >
                        <option value="topic">Topic</option>
                        <option value="subtopic">Subtopic</option>
                        <option value="concept">Concept</option>
                      </select>
                    ) : (
                      <span className="text-xs text-gray-500">{n.node_type}</span>
                    )}
                  </div>
                </div>

                <div className="flex gap-2 ml-2">

  {/* INDENT */}
  <button
    onClick={() => indentNode(n.id)}
    className="p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 transition"
    title="Indent"
  >
    <ArrowRight size={14} />
  </button>

  {/* UNINDENT */}
  <button
    onClick={() => unindentNode(n.id)}
    className="p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 transition"
    title="Unindent"
  >
    <ArrowLeft size={14} />
  </button>

  {/* EDIT / SAVE / CANCEL */}
  {isEditing ? (
    <>
      <button
        onClick={() => saveEdit(n.id)}
        className="px-3 py-1 rounded-full bg-green-100 text-green-700 text-xs hover:bg-green-200 transition"
      >
        Save
      </button>

      <button
        onClick={() => setEditingId(null)}
        className="px-3 py-1 rounded-full bg-gray-100 text-gray-600 text-xs hover:bg-gray-200 transition"
      >
        Cancel
      </button>
    </>
  ) : (
    <button
      onClick={() => startEdit(n)}
      className="px-3 py-1 rounded-full bg-blue-100 text-blue-700 text-xs hover:bg-blue-200 transition"
    >
      Edit
    </button>
  )}

  {/* DELETE */}
  <button
    onClick={() => deleteNode(n.id)}
    className="px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs flex items-center gap-1 hover:bg-red-200 transition"
  >
    <Trash2 size={12} />
    Delete
  </button>

  {/* MANAGE CONCEPT */}
  {n.node_type === "concept" && (
    <Link
      href={`/concept/${n.id}?chapter_id=${chapterId}`}
      className="px-3 py-1 rounded-full bg-indigo-100 text-indigo-700 text-xs flex items-center gap-1 hover:bg-indigo-200 transition"
    >
      <BookOpen size={12} />
      Manage Concept
    </Link>
  )}

</div>

              </div>
            </li>

            {!isCollapsed && renderNodes(n.id, level + 1)}
          </div>
        );
      });
  };

  /* -------------------- Render -------------------- */
  if (loading) {
    return (
      <div className="p-6 flex items-center gap-2 text-sm text-gray-600">
        <Loader2 className="animate-spin" size={18} />
        Loading chapter tree...
      </div>
    );
  }

  return (
    
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <Breadcrumbs
          crumbs={[
            { label: "Home", href: "/subjects" },
            // Prefer subject route; fallback to paper route; final fallback plain /chapters
            subjectId
              ? { label: "Chapters", href: `/chapters?subject_id=${subjectId}` }
              : paperId
              ? { label: "Chapters", href: `/chapters?paper_id=${paperId}` }
              : { label: "Chapters", href: "/chapters" },
            { label: chapterName || "Chapter" },
            { label: "Tree" },
          ]}
        />

        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            🌳 Chapter Tree
            {chapterName && (
              <span className="text-sm text-gray-500 ml-1">
                – {chapterName}
              </span>
            )}
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Build Topics → Subtopics → Concepts for this chapter.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {savingOrder && (
            <span className="text-xs text-gray-500 flex gap-1">
              <Loader2 className="animate-spin" size={14} />
              Saving…
            </span>
          )}
          <div className="flex items-center gap-3">

  <button
  onClick={() => {
    const fullText = buildFullTreeText();
    navigator.clipboard.writeText(fullText);
    alert("Full chapter tree copied to clipboard!");
  }}
  className="px-4 py-1.5 rounded-xl backdrop-blur-md bg-white/20 
             border border-green-300/40 text-green-700 text-xs 
             shadow-sm hover:bg-green-50/70 hover:border-green-400 
             transition-all"
>
  Copy Full Tree
</button>


  <button
    onClick={clearEntireTree}
    className="px-4 py-1.5 rounded-xl backdrop-blur-md bg-white/20 border border-red-300/40 
               text-red-600 text-xs shadow-sm hover:bg-red-50/70 hover:border-red-400 transition-all"
  >
    Clear Tree
  </button>

  <button
    onClick={() => setJsonModalOpen(true)}
    className="px-4 py-1.5 rounded-xl backdrop-blur-md bg-white/20 border border-purple-300/40 
               text-purple-700 text-xs shadow-sm hover:bg-purple-50/70 hover:border-purple-400 transition-all"
  >
    Upload JSON
  </button>

</div>

         

        </div>
      </div>

      {/* Add node buttons */}
      <div className="flex flex-wrap gap-2 text-xs">
        <button
          onClick={() => addNode("topic")}
          className="bg-blue-100 text-blue-700 px-3 py-1 rounded-full"
          >
            <Plus size={12} />
            {creating ? (
              <span className="ml-2 text-xs flex items-center gap-2">
                <Loader2 className="animate-spin" size={12} /> Creating…
              </span>
            ) : (
              <span className="ml-2">Topic</span>
            )}
          </button>
        <button
            onClick={() => addNode("subtopic")}
            className="bg-purple-100 text-purple-700 px-3 py-1 rounded-full"
            disabled={creating}
        >
          <Plus size={12} /> Subtopic
        </button>
        <button
            onClick={() => addNode("concept")}
            className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full"
            disabled={creating}
        >
          <Plus size={12} /> Concept
        </button>
      </div>

      {/* Tree */}
      <ul className="space-y-2 mt-2 relative">{renderNodes(null)}</ul>

      <JsonUploadModal
        open={jsonModalOpen}
        onClose={() => setJsonModalOpen(false)}
        chapterId={chapterId}
        onSave={(flatNodes: FlatNode[]) => {
          console.log("Flat nodes received:", flatNodes);
        }}
      />
    </div>
  );
}
