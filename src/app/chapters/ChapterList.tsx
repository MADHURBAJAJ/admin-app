"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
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
  subject_id: string;
  chapter_name: string;
  chapter_summary?: string | null;
  chapter_number: number;
  parent_id?: string | null;
  level?: number;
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
  const router = useRouter();
  const [treeExists, setTreeExists] = useState<Record<string, boolean>>({});


  useEffect(() => setItems(sorted), [sorted]);

  /* ----------------- Helpers ----------------- */
  const moveById = (list: Chapter[], fromId: string, toId: string) => {
    if (fromId === toId) return list;
    const next = [...list];
    const fromIndex = next.findIndex((x) => x.id === fromId);
    const toIndex = next.findIndex((x) => x.id === toId);
    if (fromIndex === -1 || toIndex === -1) return list;
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    return next;
  };

  useEffect(() => {
  const loadTreeStatus = async () => {
    if (!items.length) return;

    const chapterIds = items.map(c => c.id);

    const { data, error } = await supabase
      .from("chapter_tree")
      .select("chapter_id")
      .in("chapter_id", chapterIds);

    if (error) {
      console.error("Error loading tree status:", error);
      return;
    }

    // Build a map: chapter_id → true if exists
    const map: Record<string, boolean> = {};
    data.forEach(row => {
      map[row.chapter_id] = true;
    });

    setTreeExists(map);
  };

  loadTreeStatus();
}, [items]);

  const isDescendant = (sourceId: string, targetId: string): boolean => {
    const stack = [sourceId];
    while (stack.length > 0) {
      const current = stack.pop();
      const children = items.filter((x) => x.parent_id === current);
      for (const child of children) {
        if (child.id === targetId) return true;
        stack.push(child.id);
      }
    }
    return false;
  };

  const getDescendantIds = (chapterId: string, list = items): string[] => {
    const children = list.filter((x) => x.parent_id === chapterId);
    let ids: string[] = [];
    for (const child of children) {
      ids.push(child.id);
      ids = ids.concat(getDescendantIds(child.id, list));
    }
    return ids;
  };

  /* ----------------- Drag Handlers ----------------- */
  const onDragStart = (e: React.DragEvent<HTMLLIElement>, id: string) => {
    setDraggingId(id);
    e.dataTransfer.setData("text/plain", id);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (e: React.DragEvent<HTMLLIElement>, overId: string) => {
    e.preventDefault();
    if (!draggingId || draggingId === overId) return;
    setItems((prev) => moveById(prev, draggingId, overId));
  };

  const onDragEnd = async () => {
    if (!draggingId) return;
    const subjectId = items[0]?.subject_id;
    const order = items.map((c) => c.id);
    setDraggingId(null);

    try {
      const { error } = await supabase.rpc("reorder_chapters", {
        p_subject_id: subjectId,
        p_order: order,
      });
      if (error) throw error;

      setItems(items.map((c, i) => ({ ...c, chapter_number: i + 1 })));
      setTimeout(() => refreshAction?.(), 300);
    } catch (err) {
      console.error("Reorder failed:", err);
    }
  };

  /* ----------------- Indent / Unindent ----------------- */
  const handleIndent = async (id: string) => {
    const index = items.findIndex((x) => x.id === id);
    if (index <= 0) return;

    const moved = items[index];
    const prev = items[index - 1];
    if (!prev) return;

    if (isDescendant(prev.id, moved.id))
      return alert("Cannot indent into own child");

    const newLevel = Math.min((prev.level ?? 0) + 1, 10);
    const newParentId = prev.id;

    const updated = { ...moved, parent_id: newParentId, level: newLevel };
    const newItems = [...items];
    newItems[index] = updated;
    setItems(newItems);

    await supabase
      .from("chapters")
      .update({ parent_id: newParentId, level: newLevel })
      .eq("id", id);
  };

  const handleUnindent = async (id: string) => {
    const index = items.findIndex((x) => x.id === id);
    if (index === -1) return;

    const moved = items[index];
    const currentLevel = moved.level ?? 0;
    if (currentLevel <= 0) return;

    const newLevel = currentLevel - 1;
    let newParentId: string | null = null;

    if (newLevel > 0) {
      for (let i = index - 1; i >= 0; i--) {
        const candidate = items[i];
        if ((candidate.level ?? 0) === newLevel - 1) {
          newParentId = candidate.id;
          break;
        }
      }
    }

    const updated = { ...moved, parent_id: newParentId, level: newLevel };
    const newItems = [...items];
    newItems[index] = updated;
    setItems(newItems);

    await supabase
      .from("chapters")
      .update({ parent_id: newParentId, level: newLevel })
      .eq("id", id);
  };

  /* ----------------- Delete + Auto-Promote Orphans ----------------- */
  const promoteOrphans = async () => {
    const { data: allChapters, error: fetchErr } = await supabase
      .from("chapters")
      .select("id, parent_id");

    if (fetchErr || !allChapters) return;

    const validIds = new Set(allChapters.map((c) => c.id));
    const orphanIds = allChapters
      .filter((c) => c.parent_id && !validIds.has(c.parent_id))
      .map((c) => c.id);

    if (orphanIds.length === 0) return;

    const { error } = await supabase
      .from("chapters")
      .update({ parent_id: null, level: 0 })
      .in("id", orphanIds);

    if (error) console.error("Error promoting orphans:", error.message);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this chapter?")) return;

    const descendants = getDescendantIds(id);
    const allIds = [id, ...descendants];

    const { error } = await supabase
      .from("chapters")
      .delete()
      .in("id", allIds);

    if (error) return alert("Error deleting: " + error.message);

    await promoteOrphans();
    await refreshAction?.();
  };

  const handleDeleteSelected = async () => {
    if (selectedIds.length === 0) return alert("No chapters selected");

    let allIdsToDelete = [...selectedIds];
    for (const id of selectedIds) {
      const descendants = getDescendantIds(id);
      allIdsToDelete.push(...descendants);
    }
    allIdsToDelete = [...new Set(allIdsToDelete)];

    if (
      !confirm(
        `Delete ${allIdsToDelete.length} chapters (including nested ones)?`
      )
    )
      return;

    const { error } = await supabase
      .from("chapters")
      .delete()
      .in("id", allIdsToDelete);

    if (error) {
      alert("Error deleting chapters: " + error.message);
      return;
    }

    await promoteOrphans();
    setSelectedIds([]);
    await refreshAction?.();
  };

  /* ----------------- Edit / Save ----------------- */
  const handleSave = async (id: string) => {
    await supabase
      .from("chapters")
      .update({ chapter_name: editName, chapter_summary: editSummary })
      .eq("id", id);
    setEditingId(null);
    await refreshAction?.();
  };

  /* ----------------- Selection ----------------- */
  const toggleSelect = (id: string) => {
    const descendants = getDescendantIds(id);
    const allToToggle = [id, ...descendants];
    setSelectedIds((prev) => {
      const isSelected = prev.includes(id);
      if (isSelected) {
        return prev.filter((x) => !allToToggle.includes(x));
      } else {
        return [...new Set([...prev, ...allToToggle])];
      }
    });
  };

  const selectAll = () => {
    const allIds = items.map((i) => i.id);
    setSelectedIds((prev) =>
      prev.length === allIds.length ? [] : allIds
    );
  };

  /* ----------------- Manual Refresh ----------------- */
  const handleManualRefresh = () => {
    try {
      if (typeof refreshAction === "function") {
        refreshAction();
      } else {
        router.refresh();
      }
    } catch {
      router.refresh();
    }
  };

  /* ----------------- Navigate to Manage Content ----------------- */
  const handleManageContent = (chapterId: string) => {
    router.push(
  `/content?course_id=${courseId}&level_id=${levelId}&group_id=${groupId}&paper_id=${paperId}&subject_id=${subjectId}&chapter_id=${chapterId}`
);

  };

  /* ----------------- Create Tree ----------------- */
const handleCreateTree = (chapterId: string) => {
  router.push(`/tree?chapter_id=${chapterId}&subject_id=${subjectId}`);
};

/* ----------------- Manage Existing Tree ----------------- */
const handleManageTree = (chapterId: string) => {
  router.push(`/tree?chapter_id=${chapterId}&subject_id=${subjectId}`);
};

  /* ----------------- Recursive Renderer ----------------- */
  const renderChapters = (
    parentId: string | null,
    level = 0,
    prefix = ""
  ): any[] =>
    items
      .filter((c) => c.parent_id === parentId)
      .map((c, index) => {
        const numberPrefix = prefix ? `${prefix}.${index + 1}` : `${index + 1}`;
        const isDragging = draggingId === c.id;
        const isEditing = editingId === c.id;
        const isCollapsed = collapsed[c.id] ?? false;
        const children = items.filter((x) => x.parent_id === c.id);

        return (
          <div key={c.id}>
            <li
              draggable={!isEditing}
              onDragStart={(e) => onDragStart(e, c.id)}
              onDragOver={(e) => onDragOver(e, c.id)}
              onDragEnd={onDragEnd}
              className={[
                "relative flex items-start justify-between border rounded p-2 bg-white transition-all duration-150",
                "cursor-move select-none",
                isDragging ? "ring-2 ring-purple-500 bg-purple-50 shadow-md" : "",
                selectedIds.includes(c.id)
                  ? "bg-purple-50 border-purple-400"
                  : "",
              ].join(" ")}
              style={{ marginLeft: `${level * 24}px` }}
            >
              {level > 0 && (
                <div
                  className="absolute left-[-12px] top-0 bottom-0 border-l border-gray-300"
                  style={{ height: "100%", zIndex: 0 }}
                />
              )}

              <div className="flex-1 mr-3 z-10">
                <div className="text-xs text-gray-400 -mt-1 mb-1">⋮⋮ drag</div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(c.id)}
                    onChange={() => toggleSelect(c.id)}
                    className="accent-purple-600"
                  />

                  {children.length > 0 && (
                    <button
                      onClick={() =>
                        setCollapsed((prev) => ({
                          ...prev,
                          [c.id]: !prev[c.id],
                        }))
                      }
                      className="text-gray-500 hover:text-black transition"
                    >
                      {isCollapsed ? (
                        <ChevronRight size={16} />
                      ) : (
                        <ChevronDown size={16} />
                      )}
                    </button>
                  )}

                  {isEditing ? (
                    <input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="border p-1 rounded w-full text-sm mb-1"
                    />
                  ) : (
                    <p className="font-medium">
                      {numberPrefix}. {c.chapter_name}
                    </p>
                  )}
                </div>

                {isEditing ? (
                  <textarea
                    value={editSummary}
                    onChange={(e) => setEditSummary(e.target.value)}
                    rows={2}
                    className="border p-1 rounded w-full text-xs text-gray-600"
                    placeholder="Short summary (optional)"
                  />
                ) : (
                  c.chapter_summary && (
                    <p className="text-xs text-gray-500">{c.chapter_summary}</p>
                  )
                )}
              </div>

              {/* ✅ Horizontal buttons */}
              <div className="flex gap-2 items-center text-sm">
                <button
                  onClick={() => handleIndent(c.id)}
                  title="Indent"
                  className="text-gray-400 hover:text-gray-800"
                >
                  <ArrowRight size={14} />
                </button>
                <button
                  onClick={() => handleUnindent(c.id)}
                  title="Unindent"
                  className="text-gray-400 hover:text-gray-800"
                >
                  <ArrowLeft size={14} />
                </button>

                {isEditing ? (
                  <>
                    <button
                      onClick={() => handleSave(c.id)}
                      className="text-green-600 hover:underline"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="text-gray-500 hover:underline"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        setEditingId(c.id);
                        setEditName(c.chapter_name);
                        setEditSummary(c.chapter_summary || "");
                      }}
                      className="text-blue-600 hover:underline"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => handleDelete(c.id)}
                      className="text-red-600 hover:underline"
                    >
                      Delete
                    </button>

                    {/* ✅ New Manage Content Button */}
                    <button
                      onClick={() => handleManageContent(c.id)}
                      className="flex items-center gap-1 bg-gradient-to-r from-indigo-500 to-purple-500 text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-sm hover:shadow-md hover:scale-[1.03] active:scale-[0.98] transition-all duration-200"
                      title="View and manage content for this chapter"
                    >
                      <Sparkles size={14} className="animate-pulse" />
                      Manage Content
                    </button>
                    
                    {/* Create or Manage Tree */}
{treeExists[c.id] ? (
  <button
    onClick={() => handleManageTree(c.id)}
    className="flex items-center gap-1 bg-gradient-to-r from-green-600 to-lime-600 text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-sm hover:shadow-md hover:scale-[1.03] active:scale-[0.98] transition-all duration-200"
  >
    <Sparkles size={14} className="animate-pulse" />
    Manage Tree
  </button>
) : (
  <button
    onClick={() => handleCreateTree(c.id)}
    className="flex items-center gap-1 bg-gradient-to-r from-emerald-500 to-teal-600 text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-sm hover:shadow-md hover:scale-[1.03] active:scale-[0.98] transition-all duration-200"
  >
    <Sparkles size={14} className="animate-pulse" />
    Create Tree
  </button>
)}


                  </>
                )}
              </div>
            </li>

            {!isCollapsed &&
              children.length > 0 &&
              renderChapters(c.id, level + 1, numberPrefix)}
          </div>
        );
      });

  /* ----------------- Render Wrapper ----------------- */
  return (
    <div className="mt-4 border-t pt-3">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-semibold flex items-center gap-2">
          📘 Chapters
          <button
            onClick={handleManualRefresh}
            className="text-xs bg-gray-100 border px-2 py-1 rounded hover:bg-gray-200"
          >
            🔄 Refresh
          </button>
          <button
            onClick={selectAll}
            className="text-xs text-blue-500 underline ml-2"
          >
            {selectedIds.length > 0 ? "Deselect All" : "Select All"}
          </button>
        </h3>

        {selectedIds.length > 0 && (
          <button
            onClick={handleDeleteSelected}
            className="flex items-center gap-1 bg-red-500 text-white text-xs px-3 py-1 rounded hover:bg-red-600"
          >
            <Trash2 size={14} />
            Delete Selected ({selectedIds.length})
          </button>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-gray-500 mt-2">No chapters added yet.</p>
      ) : (
        <ul className="space-y-2 mt-2 relative">{renderChapters(null)}</ul>
      )}
    </div>
  );
}
