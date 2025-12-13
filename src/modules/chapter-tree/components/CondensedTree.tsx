"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Trash2,
  Pencil,
  Eye,
  TypeIcon as Type,
  Save,
  X,
} from "lucide-react";

export default function CondensedTree({
  nodes,
  setNodesAction,
  chapterId,
}: {
  nodes: any[];
  setNodesAction: React.Dispatch<React.SetStateAction<any[]>>;
  chapterId: string;
}) {
  const [openNode, setOpenNode] = useState<string | null>(null); // View panel
  const [editNode, setEditNode] = useState<string | null>(null); // Edit panel

  const sorted = useMemo(
    () => [...nodes].sort((a, b) => a.order_index - b.order_index),
    [nodes]
  );

  /* ------------------ Helpers ------------------ */

  const moveById = (list: any[], fromId: string, toId: string) => {
    if (fromId === toId) return list;
    const next = [...list];
    const fromIndex = next.findIndex((x) => x.id === fromId);
    const toIndex = next.findIndex((x) => x.id === toId);

    if (fromIndex === -1 || toIndex === -1) return list;

    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);

    return next;
  };

  const onDragStart = (e: React.DragEvent<HTMLDivElement>, id: string) => {
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>, overId: string) => {
    e.preventDefault();
    const draggedId = e.dataTransfer.getData("text/plain");
    if (!draggedId) return;

    setNodesAction(moveById(nodes, draggedId, overId));
  };

  const handleIndent = (id: string) => {
    const idx = sorted.findIndex((n) => n.id === id);
    if (idx <= 0) return;

    const prev = sorted[idx - 1];

    const updated = sorted.map((n) =>
      n.id === id
        ? { ...n, parent_id: prev.id, level: (prev.level ?? 0) + 1 }
        : n
    );

    setNodesAction(updated);
  };

  const handleUnindent = (id: string) => {
    const idx = sorted.findIndex((n) => n.id === id);
    if (idx === -1) return;

    const node = sorted[idx];
    if (node.level <= 0) return;

    const newLevel = node.level - 1;
    let newParent: string | null = null;

    for (let i = idx - 1; i >= 0; i--) {
      const candidate = sorted[i];
      if (candidate.level === newLevel - 1) {
        newParent = candidate.id;
        break;
      }
    }

    const updated = sorted.map((n) =>
      n.id === id
        ? { ...n, parent_id: newParent, level: newLevel }
        : n
    );

    setNodesAction(updated);
  };

  const handleDelete = (id: string) => {
    if (!confirm("Delete node + all children?")) return;

    const getDesc = (nodeId: string): string[] => {
      const children = sorted.filter((n) => n.parent_id === nodeId);
      let ids: string[] = [];
      for (const c of children) {
        ids.push(c.id);
        ids = ids.concat(getDesc(c.id));
      }
      return ids;
    };

    const removeIds = [id, ...getDesc(id)];
    setNodesAction(nodes.filter((n) => !removeIds.includes(n.id)));
  };

  /* ------------------ View + Edit Panels ------------------ */

  const [editValues, setEditValues] = useState({
    title: "",
    summary: "",
    explanation: "",
    examples: "",
    numericals: "",
    pyqs: "",
  });

  const startEdit = (node: any) => {
    setEditNode(node.id);
    setOpenNode(node.id);

    setEditValues({
      title: node.title ?? "",
      summary: node.summary ?? "",
      explanation: node.explanation ?? "",
      examples: (node.examples ?? []).join("\n"),
      numericals: (node.numericals ?? []).join("\n"),
      pyqs: (node.pyqs ?? []).join("\n"),
    });
  };

  const saveEdit = (id: string) => {
    setNodesAction(
      nodes.map((n) =>
        n.id === id
          ? {
              ...n,
              title: editValues.title,
              summary: editValues.summary,
              explanation: editValues.explanation,
              examples: editValues.examples.split("\n").filter(Boolean),
              numericals: editValues.numericals.split("\n").filter(Boolean),
              pyqs: editValues.pyqs.split("\n").filter(Boolean),
            }
          : n
      )
    );

    setEditNode(null);
  };

  /* ------------------ Render ------------------ */

  const renderNodes = (parentId: string | null, level = 0) =>
    sorted
      .filter((n) => n.parent_id === parentId)
      .map((n) => {
        const children = sorted.filter((c) => c.parent_id === n.id);

        const typeColor =
          n.node_type === "topic"
            ? "bg-blue-100 text-blue-700"
            : n.node_type === "subtopic"
            ? "bg-purple-100 text-purple-700"
            : n.node_type === "concept"
            ? "bg-emerald-100 text-emerald-700"
            : n.node_type === "pointer"
            ? "bg-orange-100 text-orange-700"
            : "bg-gray-100 text-gray-700";

        return (
          <div key={n.id}>
            {/* Row */}
            <div
              draggable
              onDragStart={(e) => onDragStart(e, n.id)}
              onDragOver={(e) => onDragOver(e, n.id)}
              className="flex items-center gap-2 border rounded px-3 py-2 bg-white cursor-move hover:bg-gray-50"
              style={{ marginLeft: `${level * 20}px` }}
            >
              {children.length > 0 ? (
                <ChevronDown size={14} className="text-gray-400" />
              ) : (
                <ChevronRight size={14} className="opacity-0" />
              )}

              {/* Type Badge */}
              <span
                className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full ${typeColor}`}
              >
                <Type size={10} />
                {n.node_type}
              </span>

              {/* Title */}
              <span className="text-sm font-semibold">{n.title}</span>

              <div className="flex items-center gap-2 ml-auto text-gray-600">

                {/* View */}
                <button
                  onClick={() =>
                    setOpenNode(openNode === n.id ? null : n.id)
                  }
                  className="hover:text-blue-600"
                  title="View details"
                >
                  <Eye size={16} />
                </button>

                {/* Edit */}
                <button
                  onClick={() => startEdit(n)}
                  className="hover:text-purple-600"
                  title="Edit node"
                >
                  <Pencil size={16} />
                </button>

                {/* Indent */}
                <button
                  onClick={() => handleIndent(n.id)}
                  className="hover:text-black"
                >
                  <ArrowRight size={16} />
                </button>

                {/* Unindent */}
                <button
                  onClick={() => handleUnindent(n.id)}
                  className="hover:text-black"
                >
                  <ArrowLeft size={16} />
                </button>

                {/* Delete */}
                <button
                  onClick={() => handleDelete(n.id)}
                  className="hover:text-red-600"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            {/* Expanded Panel */}
            {openNode === n.id && (
              <div
                className="ml-10 mt-1 mb-3 p-3 border rounded bg-gray-50 space-y-2"
                style={{ marginLeft: `${(level + 1) * 20}px` }}
              >
                {/* VIEW MODE */}
                {editNode !== n.id ? (
                  <>
                    {n.summary && (
                      <p className="text-xs">
                        <span className="font-semibold">Summary: </span>
                        {n.summary}
                      </p>
                    )}

                    {n.explanation && (
                      <div className="text-xs">
                        <p className="font-semibold">Explanation:</p>
                        <p className="whitespace-pre-line text-gray-700">{n.explanation}</p>
                      </div>
                    )}

                    {n.examples?.length > 0 && (
                      <div className="text-xs">
                        <p className="font-semibold">Examples:</p>
                        <ul className="list-disc ml-4">
                          {n.examples.map((e: any, i: number) => (
                            <li key={i}>{e}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {n.numericals?.length > 0 && (
                      <div className="text-xs">
                        <p className="font-semibold">Numericals:</p>
                        <ul className="list-disc ml-4">
                          {n.numericals.map((e: any, i: number) => (
                            <li key={i}>{e}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {n.pyqs?.length > 0 && (
                      <div className="text-xs">
                        <p className="font-semibold">PYQs:</p>
                        <ul className="list-disc ml-4">
                          {n.pyqs.map((e: any, i: number) => (
                            <li key={i}>{e}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                ) : (
                  /* EDIT MODE */
                  <div className="space-y-2">
                    <div>
                      <p className="text-xs font-semibold">Title</p>
                      <input
                        value={editValues.title}
                        onChange={(e) =>
                          setEditValues({ ...editValues, title: e.target.value })
                        }
                        className="border w-full p-1 text-xs rounded"
                      />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">Summary</p>
                      <textarea
                        value={editValues.summary}
                        onChange={(e) =>
                          setEditValues({ ...editValues, summary: e.target.value })
                        }
                        className="border w-full p-1 text-xs rounded"
                      />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">Explanation</p>
                      <textarea
                        value={editValues.explanation}
                        onChange={(e) =>
                          setEditValues({
                            ...editValues,
                            explanation: e.target.value,
                          })
                        }
                        className="border w-full p-1 text-xs rounded"
                      />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">Examples</p>
                      <textarea
                        value={editValues.examples}
                        onChange={(e) =>
                          setEditValues({
                            ...editValues,
                            examples: e.target.value,
                          })
                        }
                        className="border w-full p-1 text-xs rounded"
                      />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">Numericals</p>
                      <textarea
                        value={editValues.numericals}
                        onChange={(e) =>
                          setEditValues({
                            ...editValues,
                            numericals: e.target.value,
                          })
                        }
                        className="border w-full p-1 text-xs rounded"
                      />
                    </div>

                    <div>
                      <p className="text-xs font-semibold">PYQs</p>
                      <textarea
                        value={editValues.pyqs}
                        onChange={(e) =>
                          setEditValues({
                            ...editValues,
                            pyqs: e.target.value,
                          })
                        }
                        className="border w-full p-1 text-xs rounded"
                      />
                    </div>

                    {/* Save + Cancel */}
                    <div className="flex gap-3">
                      <button
                        onClick={() => saveEdit(n.id)}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs bg-green-600 text-white rounded hover:bg-green-700"
                      >
                        <Save size={12} />
                        Save
                      </button>

                      <button
                        onClick={() => setEditNode(null)}
                        className="flex items-center gap-1 px-3 py-1.5 text-xs bg-gray-300 rounded hover:bg-gray-400"
                      >
                        <X size={12} />
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {children.length > 0 && renderNodes(n.id, level + 1)}
          </div>
        );
      });

  return (
    <div className="mt-3">
      <h3 className="text-sm text-gray-600 mb-2 font-semibold">
        Condensed Chapter Tree (Fast Hierarchy Editor)
      </h3>

      <div className="space-y-1">{renderNodes(null, 0)}</div>
    </div>
  );
}
