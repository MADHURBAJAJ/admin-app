"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Copy } from "lucide-react";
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
  Loader2,
} from "lucide-react";
import { buildQueryParams } from "@/lib/buildQueryParams";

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
  const [copiedId, setCopiedId] = useState<string | null>(null);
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
      // Only consider a chapter to "have a tree" when a root topic node exists.
      // This prevents false positives from other non-root nodes.
      const { data, error } = await supabase
        .from("chapter_tree")
        .select("chapter_id")
        .in("chapter_id", chapterIds)
        .eq("node_type", "topic")
        .is("parent_id", null);

      if (error) return console.error(error);

      const m: Record<string, boolean> = {};
      data.forEach((d) => (m[d.chapter_id] = true));
      // If a recent tree was just created (optimistic flow), honor that too.
      try {
        if (typeof window !== "undefined") {
          const created = localStorage.getItem("chapter_tree_created");
          const creating = localStorage.getItem("chapter_tree_creating");
          if (created && chapterIds.includes(created)) {
            m[created] = true;
            localStorage.removeItem("chapter_tree_created");
          }

          // reflect in-progress creation as well
          if (creating && chapterIds.includes(creating)) {
            m[creating] = false; // ensure key exists in map (false means not yet in DB)
          }
        }
      } catch (e) {
        // ignore storage errors
      }

      setTreeExists(m);
    };

    loadTreeStatus();
  }, [items, subjectId, paperId, groupId]);

  useEffect(() => {
    const onStorage = (ev: StorageEvent) => {
      try {
        if (ev.key === "chapter_tree_created" && ev.newValue) {
          // mark created chapter as having a tree
          setTreeExists((prev) => ({ ...(prev || {}), [ev.newValue as string]: true }));
          try {
            localStorage.removeItem("chapter_tree_created");
          } catch (e) {}
        }

        if (ev.key === "chapter_tree_creating") {
          const v = ev.newValue;
          setCreatingId(v || null);
        }
      } catch (e) {
        // ignore
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("storage", onStorage);
    }

    return () => {
      if (typeof window !== "undefined") {
        window.removeEventListener("storage", onStorage);
      }
    };
  }, []);

  // reflect in-progress creation flag from storage so we can show spinners/disabled buttons
  const [creatingId, setCreatingId] = useState<string | null>(null);
  useEffect(() => {
    try {
      if (typeof window !== "undefined") {
        const creating = localStorage.getItem("chapter_tree_creating");
        setCreatingId(creating || null);
      }
    } catch (e) {
      setCreatingId(null);
    }
  }, [subjectId, paperId, groupId]);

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
        group_id: groupId || null,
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
        group_id: groupId || null,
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
    // Require at least a subject or a paper to be present. Group alone is not sufficient.
    if (!subjectId && !paperId) {
      return alert("Select a subject or paper before managing content.");
    }
    const q = buildQueryParams({ subject_id: subjectId, paper_id: paperId, group_id: groupId });
    const prefix = q ? `?${q}&` : `?`;
    router.push(`/content${prefix}chapter_id=${encodeURIComponent(id)}`);
  };

  const goToTree = (id: string) => {
    // Require at least a subject or a paper to be present. Group alone is not sufficient.
    if (!subjectId && !paperId) {
      return alert("Select a subject or paper before opening the tree.");
    }
    const q = buildQueryParams({ subject_id: subjectId, paper_id: paperId, group_id: groupId });
    const prefix = q ? `?chapter_id=${encodeURIComponent(id)}&${q}` : `?chapter_id=${encodeURIComponent(id)}`;
    router.push(`/tree${prefix}`);
  };

  /* -------------------------------------------------------
     RENDER NODE (recursive)
  ------------------------------------------------------- */
  // Helper: format chapter tree as outline
  type TreeNode = {
    id: string;
    parent_id: string | null;
    node_type?: string;
    title: string;
    summary?: string;
    short_explanation?: string;
    node_path?: string;
  };
  const formatTree = (nodes: TreeNode[], parentId: string | null = null, level: number = 0): string => {
    let text = "";
    nodes
      .filter((n: TreeNode) => n.parent_id === parentId)
      .sort((a: TreeNode, b: TreeNode) => (a.node_path || "").localeCompare(b.node_path || ""))
      .forEach((n: TreeNode) => {
        text += `${"  ".repeat(level)}- ${n.node_type?.toUpperCase?.() || "NODE"}: ${n.title}\n`;
        if (n.summary) text += `${"  ".repeat(level + 1)}Summary: ${n.summary}\n`;
        if (n.short_explanation) text += `${"  ".repeat(level + 1)}Explanation: ${n.short_explanation}\n`;
        text += formatTree(nodes, n.id, level + 1);
      });
    return text;
  };

  const renderNodes = (parentId: string | null, level = 0, prefix = "") =>
    items
      .filter((c) => c.parent_id === parentId)
      .map((c, idx) => {
        const numberPrefix = prefix ? `${prefix}.${idx + 1}` : `${idx + 1}`;
        const children = items.filter((x) => x.parent_id === c.id);
        const isOpen = !collapsed[c.id];
        const isEditing = editingId === c.id;

        // Helper: build indented chapter name
        const indentedName = `${'  '.repeat(level)}${c.chapter_name}`;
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
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{numberPrefix}. {c.chapter_name}</p>
                      <button
                        className="text-gray-400 hover:text-gray-700 transition"
                        title="Copy chapter name and tree"
                        onClick={async (e) => {
                          e.preventDefault();
                          try {
                            let textToCopy = indentedName;
                            if (treeExists[c.id]) {
                              // Fetch tree nodes for this chapter
                              const { data: nodes, error } = await supabase
                                .from("chapter_tree")
                                .select("id, parent_id, node_type, title, summary, short_explanation, node_path")
                                .eq("chapter_id", c.id);
                              if (!error && nodes && nodes.length > 0) {
                                textToCopy = `CHAPTER: ${c.chapter_name}\n\n` + formatTree(nodes);
                              }
                            }
                            await navigator.clipboard.writeText(textToCopy);
                            setCopiedId(c.id);
                            setTimeout(() => setCopiedId((prev) => (prev === c.id ? null : prev)), 1200);
                          } catch {}
                        }}
                      >
                        {copiedId === c.id ? (
                          <span className="text-green-600 text-xs">Copied!</span>
                        ) : (
                          <Copy size={16} />
                        )}
                      </button>
                    </div>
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
                      disabled={creatingId === c.id}
                    >
                      <Sparkles size={14} />
                      {creatingId === c.id ? (
                        <span className="flex items-center gap-2">
                          <Loader2 className="animate-spin" size={14} />
                          Creating…
                        </span>
                      ) : treeExists[c.id] ? (
                        "Manage Tree"
                      ) : (
                        "Create Tree"
                      )}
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
  // Helper: format all chapters (with or without tree)
  const formatAllChapters = async (withTree: boolean = false, onlyIds: string[] = []): Promise<string> => {
    let text = '';
    // If onlyIds is provided, filter items to those ids (in their original order)
    const filtered = onlyIds.length ? items.filter(c => onlyIds.includes(c.id)) : [];
    for (let i = 0; i < filtered.length; i++) {
      const c = filtered[i];
      const numberPrefix = (() => {
        // Find the prefix as in renderNodes
        let prefix = '';
        let parent: Chapter | null = c.parent_id ? items.find(x => x.id === c.parent_id) || null : null;
        let stack: number[] = [];
        let current: Chapter = c;
        while (parent) {
          const p = parent; // non-nullable for this iteration
          const siblings = items.filter(x => x.parent_id === p.parent_id);
          const idx = siblings.findIndex(x => x.id === p.id);
          stack.unshift(idx + 1);
          current = p;
          if (p.parent_id) {
            const nextParent = items.find(x => x.id === p.parent_id) || null;
            parent = nextParent;
          } else {
            parent = null;
          }
        }
        const siblings = items.filter(x => x.parent_id === c.parent_id);
        const idx = siblings.findIndex(x => x.id === c.id);
        stack.push(idx + 1);
        return stack.join('.');
      })();
      text += `${'  '.repeat(c.level)}${numberPrefix}. ${c.chapter_name}\n`;
      if (withTree && treeExists[c.id]) {
        // Fetch tree nodes for this chapter
        const { data: nodes, error } = await supabase
          .from("chapter_tree")
          .select("id, parent_id, node_type, title, summary, short_explanation, node_path")
          .eq("chapter_id", c.id);
        if (!error && nodes && nodes.length > 0) {
          text += formatTree(nodes as TreeNode[], null, 1); // indent tree under chapter
        }
      }
    }
    return text;
  };

  // State for top copy button
  const [copyingAll, setCopyingAll] = useState<'none' | 'plain' | 'tree' | 'done-plain' | 'done-tree'>('none');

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

        <div className="flex items-center gap-2">
          <button
            className="text-xs px-2 py-1 border rounded bg-white hover:bg-gray-50"
            onClick={async () => {
              if (!selectedIds.length) {
                setCopyingAll('none');
                alert('Please select at least one chapter to copy.');
                return;
              }
              setCopyingAll('plain');
              const text = await formatAllChapters(false, selectedIds);
              await navigator.clipboard.writeText(text);
              setCopyingAll('done-plain');
              setTimeout(() => setCopyingAll('none'), 1200);
            }}
            disabled={copyingAll !== 'none'}
            title="Copy selected chapter names with indent"
          >
            {copyingAll === 'plain' ? 'Copying…' : copyingAll === 'done-plain' ? 'Copied!' : 'Copy Selected'}
          </button>
          <button
            className="text-xs px-2 py-1 border rounded bg-green-50 hover:bg-green-100 text-green-700"
            onClick={async () => {
              if (!selectedIds.length) {
                setCopyingAll('none');
                alert('Please select at least one chapter to copy.');
                return;
              }
              setCopyingAll('tree');
              const text = await formatAllChapters(true, selectedIds);
              await navigator.clipboard.writeText(text);
              setCopyingAll('done-tree');
              setTimeout(() => setCopyingAll('none'), 1200);
            }}
            disabled={copyingAll !== 'none'}
            title="Copy selected chapters with tree"
          >
            {copyingAll === 'tree' ? 'Copying…' : copyingAll === 'done-tree' ? 'Copied!' : 'Copy Selected + Trees'}
          </button>
        </div>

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
