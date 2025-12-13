"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

import {
  moveById,
  isDescendant,
  getDescendants,
  saveReorderToDB,
  computeIndent,
  computeUnindent,
  promoteOrphans,
} from "@/modules/chapters/list/utils/reorder";

import {
  ChevronRight,
  ChevronDown,
  ArrowRight,
  ArrowLeft,
  Trash2,
  Sparkles,
} from "lucide-react";

type Chapter = {
  id: string;
  chapter_name: string;
  chapter_summary: string | null;
  chapter_number: number;
  parent_id: string | null;
  level: number;
};

export default function ChapterList({
  chapters,
  refreshAction,
  courseId,
  levelId,
  groupId,
  paperId,
  subjectId,
}: {
  chapters: Chapter[];
  refreshAction: () => Promise<void> | void;
  courseId: string | null;
  levelId: string | null;
  groupId: string | null;
  paperId: string | null;
  subjectId: string | null;
}) {
  const router = useRouter();

  /* -------------------------------------------------------
     Local state
  ------------------------------------------------------- */
  const sorted = useMemo(
    () => [...chapters].sort((a, b) => a.chapter_number - b.chapter_number),
    [chapters]
  );

  const [items, setItems] = useState<Chapter[]>(sorted);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editSummary, setEditSummary] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [treeExists, setTreeExists] = useState<Record<string, boolean>>({});

  useEffect(() => setItems(sorted), [sorted]);

  /* -------------------------------------------------------
     Load tree existence map
  ------------------------------------------------------- */
  useEffect(() => {
    const loadTreeStatus = async () => {
      if (!items.length) return;

      const chapterIds = items.map((c) => c.id);
      const { data, error } = await supabase
        .from("chapter_tree")
        .select("chapter_id")
        .in("chapter_id", chapterIds);

      if (error) return console.error(error);

      const m: Record<string, boolean> = {};
      data.forEach((d) => (m[d.chapter_id] = true));
      setTreeExists(m);
    };

    loadTreeStatus();
  }, [items]);

  /* -------------------------------------------------------
     DRAG HANDLERS
  ------------------------------------------------------- */
  const onDragStart = (e: React.DragEvent<HTMLLIElement>, id: string) => {
    setDraggingId(id);
    e.dataTransfer.setData("text/plain", id);
  };

  const onDragOver = (e: React.DragEvent<HTMLLIElement>, overId: string) => {
    e.preventDefault();
    if (!draggingId || draggingId === overId) return;

    setItems((prev) => moveById(prev, draggingId, overId));
  };

  const onDragEnd = async () => {
    if (!draggingId) return;

    try {
      await saveReorderToDB({ items, subjectId, paperId });

      // update local numbers
      setItems((prev) =>
        prev.map((c, i) => ({ ...c, chapter_number: i + 1 }))
      );

      setTimeout(() => refreshAction?.(), 200);
    } catch (err) {
      console.error("Reorder error", err);
    }
  };

  /* -------------------------------------------------------
     INDENT
  ------------------------------------------------------- */
  const handleIndent = async (id: string) => {
    const result = computeIndent(items, id);
    if (!result) return;

    const { newParentId, newLevel } = result;

    // prevent indent inside descendant
    if (isDescendant(items, id, newParentId))
      return alert("Cannot indent under a descendant.");

    await supabase
      .from("chapters")
      .update({
        parent_id: newParentId,
        level: newLevel,
        subject_id: subjectId || null,
        paper_id: paperId || null,
      })
      .eq("id", id);

    setItems((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, parent_id: newParentId, level: newLevel } : c
      )
    );
  };

  /* -------------------------------------------------------
     UNINDENT
  ------------------------------------------------------- */
  const handleUnindent = async (id: string) => {
    const result = computeUnindent(items, id);
    if (!result) return;

    const { newParentId, newLevel } = result;

    await supabase
      .from("chapters")
      .update({
        parent_id: newParentId,
        level: newLevel,
        subject_id: subjectId || null,
        paper_id: paperId || null,
      })
      .eq("id", id);

    setItems((prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, parent_id: newParentId, level: newLevel } : c
      )
    );
  };

  /* -------------------------------------------------------
     DELETE SINGLE
  ------------------------------------------------------- */
  const handleDelete = async (id: string) => {
    if (!confirm("Delete this chapter and its subchapters?")) return;

    const descendants = getDescendants(items, id);
    const allIds = [id, ...descendants];

    await supabase.from("chapters").delete().in("id", allIds);

    await promoteOrphans();
    await refreshAction?.();
  };

  /* -------------------------------------------------------
     DELETE MULTIPLE
  ------------------------------------------------------- */
  const handleDeleteSelected = async () => {
    if (!selectedIds.length) return;

    let allToDelete = [...selectedIds];
    selectedIds.forEach((id) => {
      allToDelete.push(...getDescendants(items, id));
    });
    allToDelete = [...new Set(allToDelete)];

    if (!confirm(`Delete ${allToDelete.length} chapters?`)) return;

    await supabase.from("chapters").delete().in("id", allToDelete);

    await promoteOrphans();
    setSelectedIds([]);
    await refreshAction?.();
  };

  /* -------------------------------------------------------
     EDIT
  ------------------------------------------------------- */
  const handleSave = async (id: string) => {
    await supabase
      .from("chapters")
      .update({ chapter_name: editName, chapter_summary: editSummary })
      .eq("id", id);

    setEditingId(null);
    refreshAction?.();
  };

  /* -------------------------------------------------------
     SELECTION
  ------------------------------------------------------- */
  const toggleSelect = (id: string) => {
    const children = getDescendants(items, id);
    const all = [id, ...children];

    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => !all.includes(x))
        : [...new Set([...prev, ...all])]
    );
  };

  const selectAll = () => {
    const allIds = items.map((i) => i.id);
    setSelectedIds((prev) =>
      prev.length === allIds.length ? [] : allIds
    );
  };

  /* -------------------------------------------------------
     NAVIGATION
  ------------------------------------------------------- */
  const handleManageContent = (id: string) => {
    const param = subjectId
      ? `subject_id=${subjectId}`
      : `paper_id=${paperId}`;
    router.push(`/content?${param}&chapter_id=${id}`);
  };

  const goToTree = (id: string) => {
    const param = subjectId
      ? `subject_id=${subjectId}`
      : `paper_id=${paperId}`;
    router.push(`/tree?chapter_id=${id}&${param}`);
  };

  /* -------------------------------------------------------
     RENDER NODE (recursive)
  ------------------------------------------------------- */
  const renderNodes = (parentId: string | null, level = 0, prefix = "") =>
    items
      .filter((c) => c.parent_id === parentId)
      .map((c, idx) => {
        const numberPrefix = prefix ? `${prefix}.${idx + 1}` : `${idx + 1}`;
        const children = items.filter((x) => x.parent_id === c.id);
        const isOpen = !collapsed[c.id];
        const isEditing = editingId === c.id;

        return (
          <div key={c.id}>
            <li
              draggable={!isEditing}
              onDragStart={(e) => onDragStart(e, c.id)}
              onDragOver={(e) => onDragOver(e, c.id)}
              onDragEnd={onDragEnd}
              className={[
                "flex justify-between border rounded p-2 bg-white",
                "relative select-none",
                selectedIds.includes(c.id) ? "bg-purple-50" : "",
              ].join(" ")}
              style={{ marginLeft: level * 24 }}
            >
              {/* LEFT SIDE */}
              <div className="flex-1 mr-3">
                {/* drag indicator */}
                <div className="text-xs text-gray-400 -mt-1 mb-1">⋮⋮ drag</div>

                <div className="flex items-center gap-2">
                  {/* checkbox */}
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(c.id)}
                    onChange={() => toggleSelect(c.id)}
                  />

                  {/* collapse toggle */}
                  {children.length > 0 && (
                    <button
                      onClick={() =>
                        setCollapsed((p) => ({ ...p, [c.id]: !isOpen }))
                      }
                    >
                      {isOpen ? (
                        <ChevronDown size={16} />
                      ) : (
                        <ChevronRight size={16} />
                      )}
                    </button>
                  )}

                  {/* name */}
                  {isEditing ? (
                    <input
                      className="border p-1 rounded text-sm w-full"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                    />
                  ) : (
                    <p className="font-medium">{numberPrefix}. {c.chapter_name}</p>
                  )}
                </div>

                {/* summary */}
                {isEditing ? (
                  <textarea
                    rows={2}
                    className="border p-1 rounded w-full text-xs mt-1"
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                  />
                ) : (
                  c.chapter_summary && (
                    <p className="text-xs text-gray-500 mt-1">
                      {c.chapter_summary}
                    </p>
                  )
                )}
              </div>

              {/* RIGHT BUTTONS */}
              <div className="flex items-center gap-2 text-sm">
                <button
                  className="text-gray-500"
                  onClick={() => handleIndent(c.id)}
                >
                  <ArrowRight size={14} />
                </button>

                <button
                  className="text-gray-500"
                  onClick={() => handleUnindent(c.id)}
                >
                  <ArrowLeft size={14} />
                </button>

                {isEditing ? (
                  <>
                    <button
                      className="text-green-600"
                      onClick={() => handleSave(c.id)}
                    >
                      Save
                    </button>
                    <button
                      className="text-gray-500"
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="text-blue-600"
                      onClick={() => {
                        setEditingId(c.id);
                        setEditName(c.chapter_name);
                        setEditSummary(c.chapter_summary || "");
                      }}
                    >
                      Edit
                    </button>

                    <button
                      className="text-red-600"
                      onClick={() => handleDelete(c.id)}
                    >
                      Delete
                    </button>

                    {/* Content */}
                    <button
                      onClick={() => handleManageContent(c.id)}
                      className="flex items-center gap-1 bg-indigo-600 text-white px-3 py-1 rounded-full text-xs"
                    >
                      <Sparkles size={14} />
                      Content
                    </button>

                    {/* Tree */}
                    <button
                      onClick={() => goToTree(c.id)}
                      className="flex items-center gap-1 bg-green-600 text-white px-3 py-1 rounded-full text-xs"
                    >
                      <Sparkles size={14} />
                      {treeExists[c.id] ? "Manage Tree" : "Create Tree"}
                    </button>
                  </>
                )}
              </div>
            </li>

            {/* CHILDREN */}
            {isOpen && children.length > 0 &&
              renderNodes(c.id, level + 1, numberPrefix)}
          </div>
        );
      });

  /* -------------------------------------------------------
     MAIN RENDER
  ------------------------------------------------------- */
  return (
    <div className="mt-4 border-t pt-3">
      <div className="flex justify-between items-center">
        <h3 className="font-semibold flex items-center gap-2">
          📘 Chapters
          <button
            onClick={() => refreshAction?.()}
            className="text-xs px-2 py-1 bg-gray-100 border rounded"
          >
            🔄 Refresh
          </button>
          <button
            onClick={selectAll}
            className="text-xs text-blue-500 underline"
          >
            {selectedIds.length ? "Deselect All" : "Select All"}
          </button>
        </h3>

        {selectedIds.length > 0 && (
          <button
            onClick={handleDeleteSelected}
            className="flex items-center gap-1 bg-red-500 text-white text-xs px-3 py-1 rounded"
          >
            <Trash2 size={14} />
            Delete ({selectedIds.length})
          </button>
        )}
      </div>

      {items.length ? (
        <ul className="space-y-2 mt-2">{renderNodes(null)}</ul>
      ) : (
        <p className="text-sm text-gray-500 mt-3">No chapters yet.</p>
      )}
    </div>
  );
}
