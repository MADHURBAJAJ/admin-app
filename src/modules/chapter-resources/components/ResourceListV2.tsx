
"use client";
import SendToAIModal from "@/modules/chapter-resources/components/SendToAIModal";

import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  FileText,
  Link2,
  FileQuestion,
  Box,
  ExternalLink,
  PlaySquare,
  ChevronDown,
  ChevronRight,
  Trash2,
  SendHorizonal,
  Star,
  StarOff,
  Tag,
  Eye,
  EyeOff,
  GripVertical,
  X,
} from "lucide-react";

/* ========= Types ========= */
type ContentRow = {
  id: string;
  chapter_id: string | null;
  content_type: string | null;
  title: string | null;
  description: string | null;
  file_path: string | null;
  file_url: string | null;
  youtube_url: string | null;
  transcript_text: string | null;
  extracted_text: string | null;
  transcript_status?: "pending" | "available" | "unavailable" | "error"; // ✅ FIXED
  ai_summary: string | null;
  teacher_name: string | null;
  created_by: string | null;
  created_at: string | null;

  resource_group_id: string | null;
  resource_group_title: string | null;
  sequence_number: number | null;
  tags: string[] | null;
  is_primary: boolean | null;
  chunk_count?: number | null;

  extracted_file_path?: string | null;
  extracted_file_url?: string | null;


};

import type { HierarchyObject } from "@/types/hierarchy";

type ResourceListV2Props = {
  chapterId: string;
  hierarchy: HierarchyObject | null;
  refreshFlag?: boolean;
  refreshAction?: () => void;
  onAISendAction: (
    purpose: string,
    prompt: string,
    selectedResources: any[],
    chapterId: string
) => Promise<any>;
};



const TYPE_META: Record<
  string,
  { label: string; icon: React.ReactNode; order: number }
> = {
  youtube: {
    label: "🎥 YouTube Videos",
    icon: <PlaySquare size={16} className="text-rose-600" />,
    order: 1,
  },
  pdf: {
    label: "📄 PDFs & Notes",
    icon: <FileText size={16} className="text-indigo-600" />,
    order: 2,
  },
  external_link: {
    label: "🌐 External Links",
    icon: <Link2 size={16} className="text-blue-600" />,
    order: 3,
  },
  question_paper: {
    label: "🧮 Question Papers",
    icon: <FileQuestion size={16} className="text-orange-600" />,
    order: 4,
  },
  other_resource: {
    label: "📦 Other Resources",
    icon: <Box size={16} className="text-purple-600" />,
    order: 5,
  },
};

function iconFor(type?: string | null) {
  if (!type) return <Box size={16} />;
  return TYPE_META[type]?.icon ?? <Box size={16} />;
}
function labelFor(type?: string | null) {
  if (!type) return "Other";
  return TYPE_META[type]?.label ?? "Other";
}
function safeDate(d?: string | null) {
  return d ? new Date(d).toLocaleDateString() : "";
}
function isLikelyDuplicate(a: ContentRow, b: ContentRow) {
  const sameYoutube = a.youtube_url && a.youtube_url === b.youtube_url;
  const sameFile = a.file_url && a.file_url === b.file_url;
  const sameTitleAndType =
    a.title?.trim().toLowerCase() === b.title?.trim().toLowerCase() &&
    a.content_type === b.content_type;
  return Boolean(sameYoutube || sameFile || sameTitleAndType);
}

export default function ResourceListV2({
  chapterId,
  hierarchy,
  refreshFlag,
  refreshAction,
  onAISendAction, 
}: ResourceListV2Props) {
  const [items, setItems] = useState<ContentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [collapsedGroup, setCollapsedGroup] = useState<Record<string, boolean>>(
    {}
  );
  const [collapsedType, setCollapsedType] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filterText, setFilterText] = useState("");
  const [previewOpen, setPreviewOpen] = useState<Record<string, boolean>>({});
  const [editRow, setEditRow] = useState<Record<string, Partial<ContentRow>>>(
    {}
  );
  const [showModal, setShowModal] = useState(false);
  const selectedItems = items.filter((r) => selectedIds.includes(r.id));


  const fetchContents = async () => {
    if (!chapterId) return;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("contents")
        .select("*, extracted_text, chunk_count")
        .eq("chapter_id", chapterId)
        .order("resource_group_title", { ascending: true })
        .order("content_type", { ascending: true })
        .order("sequence_number", { ascending: true, nullsFirst: true })
        .order("created_at", { ascending: false });

      if (error) throw error;
      setItems((data as ContentRow[]) || []);
    } catch (err: any) {
      console.error("Resource fetch failed:", err?.message || err);
      toast.error("Failed to load resources.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId, refreshFlag]);

  /* ====== Filtering ====== */
  const filteredItems = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return items;
    return items.filter((it) => {
      const hay =
        `${it.title || ""} ${it.description || ""} ${it.teacher_name || ""} ${(it.tags || []).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, filterText]);

  /* ====== Grouping: first by resource_group_id, then by content_type ====== */
  type GroupBucket = {
    id: string | null; // resource_group_id
    title: string; // resource_group_title or "Ungrouped"
    rows: ContentRow[];
  };
  const groupBuckets: GroupBucket[] = useMemo(() => {
    const byGroup = new Map<string, GroupBucket>();
    const UNGROUPED_KEY = "UNGROUPED";
    for (const it of filteredItems) {
      const key = it.resource_group_id || UNGROUPED_KEY;
      if (!byGroup.has(key)) {
        byGroup.set(key, {
          id: it.resource_group_id || null,
          title: it.resource_group_title || "Ungrouped",
          rows: [],
        });
      }
      byGroup.get(key)!.rows.push(it);
    }
    // sort groups by title (Ungrouped last)
    const arr = Array.from(byGroup.values()).sort((a, b) => {
      if (a.title === "Ungrouped" && b.title !== "Ungrouped") return 1;
      if (b.title === "Ungrouped" && a.title !== "Ungrouped") return -1;
      return a.title.localeCompare(b.title);
    });
    return arr;
  }, [filteredItems]);

  /* ====== Selection ====== */
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };
  const clearSelection = () => setSelectedIds([]);
  const selectAllInSection = (ids: string[]) => {
    const allSelected = ids.every((id) => selectedIds.includes(id));
    setSelectedIds((prev) =>
      allSelected ? prev.filter((id) => !ids.includes(id)) : Array.from(new Set([...prev, ...ids]))
    );
  };

  /* ====== Inline edit ====== */
  const startEdit = (row: ContentRow) => {
    setEditRow((prev) => ({
      ...prev,
      [row.id]: {
        title: row.title || "",
        description: row.description || "",
        tags: row.tags || [],
      },
    }));
  };
  const cancelEdit = (id: string) => {
    setEditRow((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
  };
  const saveEdit = async (row: ContentRow) => {
    const patch = editRow[row.id];
    if (!patch) return;
    try {
      const { error } = await supabase
        .from("contents")
        .update({
          title: patch.title ?? row.title,
          description: patch.description ?? row.description,
          tags: patch.tags ?? row.tags,
        })
        .eq("id", row.id);
      if (error) throw error;
      toast.success("Saved changes.");
      cancelEdit(row.id);
      await fetchContents();
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to save changes.");
    }
  };

  /* ====== Star / Primary ====== */
  const togglePrimary = async (row: ContentRow) => {
    try {
      const { error } = await supabase
        .from("contents")
        .update({ is_primary: !row.is_primary })
        .eq("id", row.id);
      if (error) throw error;
      await fetchContents();
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to toggle primary.");
    }
  };

  /* ====== Preview ====== */
  const togglePreview = (id: string) => {
    setPreviewOpen((p) => ({ ...p, [id]: !p[id] }));
  };

  /* ====== Ungroup / Delete group ====== */
  const ungroupWholeGroup = async (resource_group_id: string | null) => {
    if (!resource_group_id) return; // nothing to ungroup if "Ungrouped"
    const ok = confirm("Ungroup all items in this group?");
    if (!ok) return;
    try {
      const { error } = await supabase
        .from("contents")
        .update({ resource_group_id: null, resource_group_title: null })
        .eq("resource_group_id", resource_group_id);
      if (error) throw error;
      toast.success("Group removed.");
      await fetchContents();
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to ungroup items.");
    }
  };

  const deleteWholeGroup = async (resource_group_id: string | null) => {
    if (!resource_group_id) return; // cannot delete "Ungrouped" as a block
    const ok = confirm("Delete ENTIRE group (all its resources)? This cannot be undone.");
    if (!ok) return;
    try {
      const { data: idsToDelete } = await supabase
        .from("contents")
        .select("id, file_path")
        .eq("resource_group_id", resource_group_id);

      // delete any files in storage
      const paths = (idsToDelete || [])
        .map((r: any) => r.file_path)
        .filter(Boolean) as string[];
      if (paths.length) {
        await supabase.storage.from("chapter_contents").remove(paths);
      }

      const { error } = await supabase
        .from("contents")
        .delete()
        .eq("resource_group_id", resource_group_id);
      if (error) throw error;

      toast.success("Group deleted.");
      await fetchContents();
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to delete group.");
    }
  };

  const sendGroupToAI = async (rows: ContentRow[]) => {
    if (!rows.length) return;
    try {
      const res = await fetch("/api/generateTeachingPlan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterId,
          resources: rows.map((r) => ({
          id: r.id,
          title: r.title,
          content_type: r.content_type,
          youtube_url: r.youtube_url,
          transcript: r.transcript_text,   // 👈 ADD THIS
          teacher_name: r.teacher_name,
          is_primary: r.is_primary,
          tags: r.tags || [],
          }))

        }),
      });
      if (!res.ok) throw new Error(await res.text());
      toast.success("🚀 Group sent to AI.");
    } catch (err: any) {
      console.error(err);
      toast.error("Failed to send group to AI.");
    }
  };

  /* ====== Delete / bulk delete ====== */
  const handleDeleteOne = async (row: ContentRow) => {
    const ok = confirm(`Delete "${row.title || "resource"}"?`);
    if (!ok) return;
    try {
      if (row.file_path) {
        await supabase.storage.from("chapter_contents").remove([row.file_path]);
      }
      const { error } = await supabase.from("contents").delete().eq("id", row.id);
      if (error) throw error;
      toast.success("Resource deleted.");
      await fetchContents();
      setSelectedIds((prev) => prev.filter((x) => x !== row.id));
      await refreshAction?.();
    } catch (err: any) {
      console.error("Delete failed:", err?.message || err);
      toast.error("Failed to delete.");
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return toast.info("No items selected");
    const ok = confirm(`Delete ${selectedIds.length} selected resource(s)?`);
    if (!ok) return;
    try {
      // (Optional) remove any storage files
      const { data: rows } = await supabase
        .from("contents")
        .select("file_path")
        .in("id", selectedIds);

      const paths = (rows || []).map((r: any) => r.file_path).filter(Boolean);
      if (paths.length) {
        await supabase.storage.from("chapter_contents").remove(paths);
      }

      const { error } = await supabase.from("contents").delete().in("id", selectedIds);
      if (error) throw error;

      toast.success("Selected resources deleted.");
      await fetchContents();
      setSelectedIds([]);
      await refreshAction?.();
    } catch (err: any) {
      console.error("Bulk delete failed:", err?.message || err);
      toast.error("Failed to delete selected resources.");
    }
  };
  async function handleSaveSelectedToFile() {
  if (selectedItems.length === 0) {
    return toast.error("Select at least one resource!");
  }

  toast.info("Saving selected resources to files…");

  for (const r of selectedItems) {
    if (!r.extracted_text && !r.transcript_text) {
      toast.warning(`${r.title || "Untitled"} has no text.`);
      continue;
    }

    try {
      const res = await fetch("/api/content/save-to-file", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content_id: r.id }),
      });

      if (!res.ok) {
        const err = await res.json();
        console.error("Save file failed:", err);
        toast.error(`Failed for ${r.title}`);
      }
    } catch (err) {
      console.error(err);
      toast.error(`Error saving ${r.title}`);
    }
  }

  toast.success("Saved all valid resources to files!");
  await fetchContents();
}

  async function handleReindexSelected() {
  try {
    if (selectedIds.length === 0) {
      toast.error("Select at least one resource");
      return;
    }

    const contentIds = selectedIds;

    toast.info(`Reindexing ${contentIds.length} resource(s)…`);

    const res = await fetch("/api/reindex-content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contentIds }),
    });

    const data = await res.json();   // <-- THIS MUST EXIST BEFORE USING "data"

    if (!res.ok) {
      console.error("❌ Reindex error:", data);
      toast.error(data.error || "Reindex failed");
      return;
    }

    toast.success(
      `Reindexed ${data.indexed} resources. Skipped: ${data.skipped}`
    );

    await refreshAction?.();
    await fetchContents();
  } catch (err) {
    console.error("❌ Error during reindex:", err);
    toast.error("Error reindexing content");
  }
}
async function handleReindexSingle(id: string) {
  toast.info("Reindexing…");

  const res = await fetch("/api/reindex-content", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contentIds: [id] }),
  });

  const data = await res.json();
  if (!res.ok) return toast.error(data.error || "Failed");

  toast.success("Indexed!");
  await fetchContents();
  await refreshAction?.();
}




  /* ====== Drag within (group + content_type) ====== */
  const [dragState, setDragState] = useState<{
    draggingId: string | null;
    bucketKey: string | null; // `${groupId||UNGROUPED}::${type}`
  }>({ draggingId: null, bucketKey: null });

  const onDragStart = (
    e: React.DragEvent<HTMLLIElement>,
    row: ContentRow,
    bucketKey: string
  ) => {
    setDragState({ draggingId: row.id, bucketKey });
    e.dataTransfer.setData("text/plain", row.id);
    e.dataTransfer.effectAllowed = "move";
  };

  const onDragOver = (
    e: React.DragEvent<HTMLLIElement>,
    overRow: ContentRow,
    bucketKey: string
  ) => {
    e.preventDefault();
    if (!dragState.draggingId || dragState.bucketKey !== bucketKey) return;
    if (dragState.draggingId === overRow.id) return;

    setItems((prev) => {
      const copy = [...prev];
      const rowsSameBucket = copy.filter(
        (r) =>
          (r.resource_group_id || "UNGROUPED") + "::" + (r.content_type || "other_resource") ===
          bucketKey
      );
      // reorder inside that subset, then re-stitch
      const draggingIndex = rowsSameBucket.findIndex((r) => r.id === dragState.draggingId);
      const overIndex = rowsSameBucket.findIndex((r) => r.id === overRow.id);
      if (draggingIndex === -1 || overIndex === -1) return prev;

      const orderIds = rowsSameBucket.map((r) => r.id);
      orderIds.splice(overIndex, 0, orderIds.splice(draggingIndex, 1)[0]);

      // apply new sequence_number using their index (1-based)
      const updatedIds = new Set(orderIds);
      return copy.map((r) => {
        const key = r.id;
        if (!updatedIds.has(key)) return r;
        const newIndex = orderIds.indexOf(key);
        return { ...r, sequence_number: newIndex + 1 };
      });
    });
  };

  const onDragEnd = async () => {
    const { draggingId, bucketKey } = dragState;
    setDragState({ draggingId: null, bucketKey: null });
    if (!draggingId || !bucketKey) return;

    // Persist new sequence_number for the bucket rows
    const rowsInBucket = items.filter(
      (r) =>
        (r.resource_group_id || "UNGROUPED") + "::" + (r.content_type || "other_resource") ===
        bucketKey
    );
    try {
      const updates = rowsInBucket.map((r) => ({
        id: r.id,
        sequence_number: r.sequence_number ?? null,
      }));
      // Upsert via individual updates to keep it simple
      for (const u of updates) {
        await supabase.from("contents").update({ sequence_number: u.sequence_number }).eq("id", u.id);
      }
      // No toast each time; keep it quiet
    } catch (err) {
      console.error("Reorder persist failed:", err);
    }
  };

  

  /* ====== UI ====== */
  if (loading) {
    return <div className="text-gray-500 text-sm text-center py-4">Loading resources...</div>;
  }
  if (!items.length) {
    return <div className="text-gray-500 text-sm text-center py-4">No resources added yet.</div>;
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <input
            className="border rounded px-2 py-1 text-sm"
            placeholder="Filter by title / tags / teacher…"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
          />
          {filterText && (
            <Button variant="outline" size="sm" onClick={() => setFilterText("")}>
              <X size={14} className="mr-1" /> Clear
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={clearSelection}
            disabled={selectedIds.length === 0}
          >
            Clear Selection
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-red-600 border-red-200"
            onClick={handleBulkDelete}
            disabled={selectedIds.length === 0}
          >
            <Trash2 size={14} className="mr-1" />
            Delete Selected
          </Button>
          <Button
            size="sm"
            className="bg-linear-to-r from-indigo-500 to-purple-500 text-white"
            onClick={() => {
                 if (selectedIds.length === 0) return toast("Select at least one resource!");
                 setShowModal(true);
                 console.log("🧠 [ResourceListV2] Selected items before opening modal:", selectedItems);
                }  }

          >
            <SendHorizonal size={14} className="mr-1" />
            Send to AI
          </Button>
          <Button
  size="sm"
  className="bg-blue-600 text-white"
  disabled={selectedIds.length === 0}
  onClick={handleReindexSelected}
>
  🔄 Reindex Selected ({selectedIds.length})
</Button>
<Button
  size="sm"
  className="bg-green-600 text-white"
  disabled={selectedItems.length === 0}
  onClick={() => {
    // sort by sequence_number descending for bottom-to-top
    const sortedItems = [...selectedItems]
      .filter(r => r.content_type === "youtube" && r.transcript_text)
      .sort((a, b) => (b.sequence_number || 0) - (a.sequence_number || 0));

    const mergedTranscripts = sortedItems
      .map(r => `=== ${r.title || "Untitled"} ===\n${r.transcript_text}\n`)
      .join("\n\n");

    if (!mergedTranscripts) {
      toast("No transcripts available in selected videos.");
      return;
    }

    const blob = new Blob([mergedTranscripts], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `youtube_transcripts.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }}
>
  📝 Download Transcripts
</Button>
<Button
  size="sm"
  className="bg-purple-600 text-white"
  disabled={selectedItems.length === 0}
  onClick={handleSaveSelectedToFile}
>
  📦 Save Selected to File
</Button>




        </div>
      </div>

      {/* Groups */}
      {groupBuckets.map((group) => {
        const gkey = group.id || "UNGROUPED";
        const gCollapsed = collapsedGroup[gkey] ?? false;
        const rows = group.rows;

        // build type buckets inside this group
        const byType = new Map<string, ContentRow[]>();
        for (const r of rows) {
          const type = (r.content_type || "other_resource").toLowerCase();
          if (!byType.has(type)) byType.set(type, []);
          byType.get(type)!.push(r);
        }
        const typeBuckets = Array.from(byType.entries()).sort((a, b) => {
          const ao = TYPE_META[a[0]]?.order ?? 999;
          const bo = TYPE_META[b[0]]?.order ?? 999;
          return ao - bo;
        });
        

        return (
          <div key={gkey} className="rounded-xl border bg-white">
            {/* Group header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 border-b">
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    setCollapsedGroup((p) => ({ ...p, [gkey]: !gCollapsed }))
                  }
                  className="text-gray-600 hover:text-black"
                >
                  {gCollapsed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                </button>
                <span className="font-semibold">
                  {group.title}{" "}
                  <span className="text-xs text-gray-500">({rows.length})</span>
                </span>
                <span className="text-xs text-gray-400 ml-2">
  Indexed {rows.filter(r => r.chunk_count && r.chunk_count > 0).length}/{rows.length}
</span>

              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => sendGroupToAI(rows)}
                  title="Send whole group to AI"
                >
                  <SendHorizonal size={14} className="mr-1" />
                  Send group to AI
                </Button>
                {group.id && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => ungroupWholeGroup(group.id)}
                      title="Ungroup items"
                    >
                      Ungroup
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-red-600 border-red-200"
                      onClick={() => deleteWholeGroup(group.id)}
                      title="Delete entire group"
                    >
                      <Trash2 size={14} className="mr-1" />
                      Delete group
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Group body */}
            {!gCollapsed && (
              <div className="p-2">
                {typeBuckets.map(([typeKey, rowsInType]) => {
                  const tCollapsed =
                    collapsedType[gkey]?.[typeKey] ?? false;
                  const sectionIds = rowsInType.map((r) => r.id);
                  const allSelected = sectionIds.every((id) =>
                    selectedIds.includes(id)
                  );
                  const someSelected =
                    !allSelected &&
                    sectionIds.some((id) => selectedIds.includes(id));

                  const bucketKey = `${gkey}::${typeKey}`;

                  return (
                    <div key={typeKey} className="rounded-lg border mb-3">
                      {/* type header */}
                      <div className="flex items-center justify-between px-3 py-2 border-b bg-gray-50">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() =>
                              setCollapsedType((prev) => ({
                                ...prev,
                                [gkey]: {
                                  ...(prev[gkey] || {}),
                                  [typeKey]: !tCollapsed,
                                },
                              }))
                            }
                            className="text-gray-600 hover:text-black"
                          >
                            {tCollapsed ? (
                              <ChevronRight size={16} />
                            ) : (
                              <ChevronDown size={16} />
                            )}
                          </button>
                          <div className="flex items-center gap-2">
                            {iconFor(typeKey)}
                            <span className="font-semibold">
                              {labelFor(typeKey)}
                            </span>
                            <span className="text-xs text-gray-500">
                              ({rowsInType.length})
                            </span>
                          </div>
                        </div>

                        <label className="flex items-center gap-2 text-xs text-gray-600">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            ref={(el) => {
                              if (el) el.indeterminate = someSelected;
                            }}
                            onChange={() => selectAllInSection(sectionIds)}
                            className="accent-purple-600"
                          />
                          Select section
                        </label>
                      </div>

                      {/* type body */}
                      {!tCollapsed && (
                        <ul className="divide-y">
                          {rowsInType.map((row) => {
                            const checked = selectedIds.includes(row.id);

                            // duplicate marker inside section
                            const dup = rowsInType
                              .filter((r) => r.id !== row.id)
                              .some((other) => isLikelyDuplicate(row, other));

                            const editing = !!editRow[row.id];

                            return (
                              <li
                                key={row.id}
                                draggable
                                onDragStart={(e) => onDragStart(e, row, bucketKey)}
                                onDragOver={(e) => onDragOver(e, row, bucketKey)}
                                onDragEnd={onDragEnd}
                                className={[
                                  "flex items-start justify-between gap-3 px-3 py-3 hover:bg-gray-50",
                                  "transition",
                                ].join(" ")}
                              >
                                {/* left: drag + checkbox + icon */}
                                <div className="flex items-start gap-3">
                                  <span title="Drag to sort" className="mt-1 text-gray-400">
                                    <GripVertical size={16} />
                                  </span>
                                  <input
                                    type="checkbox"
                                    className="mt-1 accent-purple-600"
                                    checked={checked}
                                    onChange={() => toggleSelect(row.id)}
                                  />
                                  <div className="mt-0.5">{iconFor(row.content_type)}</div>
                                </div>

                                {/* middle: content */}
                                <div className="flex-1 min-w-0">
                                  {/* row 1: title line */}
                                  {/* 🔵 Index Status Badge */}


                                  <div className="flex items-center gap-2">
                                    {!editing ? (
                                      <p
                                        className="font-medium text-gray-800 truncate cursor-text"
                                        onDoubleClick={() => startEdit(row)}
                                        title="Double-click to edit"
                                      >
                                        {row.title || "(untitled resource)"}
                                      </p>
                                    ) : (
                                      <input
                                        className="border rounded px-2 py-1 text-sm w-full"
                                        value={String(editRow[row.id]?.title ?? "")}
                                        onChange={(e) =>
                                          setEditRow((p) => ({
                                            ...p,
                                            [row.id]: {
                                              ...p[row.id],
                                              title: e.target.value,
                                            },
                                          }))
                                        }
                                      />
                                    )}

                                    <span className="text-[11px] text-gray-400">
                                      {safeDate(row.created_at)}
                                    </span>

                                    {dup && (
                                      <span className="text-[10px] px-1.5 py-0.5 bg-yellow-100 text-yellow-800 rounded">
                                        duplicate?
                                      </span>
                                    )}
                                    {row.is_primary ? (
                                      <span className="text-[10px] px-1.5 py-0.5 bg-indigo-100 text-indigo-700 rounded">
                                        primary
                                      </span>
                                    ) : null}
                                  </div>
                                  {/* Transcript Status Badge */}
{row.content_type === "youtube" && (
  <span
    className={`
      text-xs font-medium px-2 py-1 rounded-md 
      ${
        row.transcript_status === "available"
          ? "bg-green-500/20 text-green-400"
          : row.transcript_status === "pending"
          ? "bg-yellow-500/20 text-yellow-400"
          : row.transcript_status === "error"
          ? "bg-red-500/20 text-red-400"
          : "bg-red-500/20 text-red-400"
      }
    `}
  >
    {row.transcript_status === "available"
      ? "Transcript ✓"
      : row.transcript_status === "pending"
      ? "Fetching…"
      : row.transcript_status === "error"
      ? "Error fetching"
      : "No Transcript"}
  </span>
)}
{/* Indexing Status Badge */}
{typeof row.chunk_count === "number" && (
  <span
    className={`
      ml-2 text-xs font-medium px-2 py-1 rounded-md
      ${
        row.chunk_count > 0
          ? "bg-green-500/20 text-green-600"
          : "bg-red-500/20 text-red-500"
      }
    `}
  >
    {row.chunk_count > 0
      ? `Indexed ✓ (${row.chunk_count})`
      : "Not Indexed"}
  </span>
)}

{/* When selected for reindexing — temporary loading UI */}
{selectedIds.includes(row.id) && (
  <span
    className="ml-2 text-xs font-medium px-2 py-1 rounded-md bg-blue-500/20 text-blue-600 animate-pulse"
  >
    Reindexing…
  </span>
)}



                                  {/* row 2: teacher + description */}
                                  {row.teacher_name && !editing && (
                                    <p className="text-xs text-gray-500 mt-0.5">
                                      by <span className="font-medium">{row.teacher_name}</span>
                                    </p>
                                  )}

                                  {!editing ? (
                                    row.description && (
                                      <p className="text-xs text-gray-600 mt-1 line-clamp-2">
                                        {row.description}
                                      </p>
                                    )
                                  ) : (
                                    <textarea
                                      className="border rounded px-2 py-1 text-xs text-gray-700 w-full mt-1"
                                      rows={2}
                                      value={String(editRow[row.id]?.description ?? "")}
                                      onChange={(e) =>
                                        setEditRow((p) => ({
                                          ...p,
                                          [row.id]: {
                                            ...p[row.id],
                                            description: e.target.value,
                                          },
                                        }))
                                      }
                                    />
                                  )}

                                  {/* row 3: tags */}
                                  {!editing ? (
                                    <div className="flex flex-wrap gap-1 mt-1">
                                      {(row.tags || []).map((t) => (
                                        <span
                                          key={t}
                                          className="text-[10px] bg-gray-100 text-gray-700 px-2 py-0.5 rounded"
                                        >
                                          #{t}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-2 mt-1">
                                      <Tag size={14} />
                                      <input
                                        className="border rounded px-2 py-1 text-xs w-full"
                                        placeholder="comma,separated,tags"
                                        value={String((editRow[row.id]?.tags || []).join(","))}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          const arr = val
                                            .split(",")
                                            .map((s) => s.trim())
                                            .filter(Boolean);
                                          setEditRow((p) => ({
                                            ...p,
                                            [row.id]: { ...p[row.id], tags: arr },
                                          }));
                                        }}
                                      />
                                    </div>
                                  )}

                                  {/* row 4: AI summary */}
                                  {row.ai_summary && !editing && (
                                    <div className="mt-2 text-xs text-gray-600 bg-gray-50 border rounded p-2">
                                      <span className="font-semibold">AI summary:</span>{" "}
                                      {row.ai_summary}
                                    </div>
                                  )}

                                  {/* row 5: preview (toggle) */}
                                  {row.youtube_url && previewOpen[row.id] && (
                                    <div className="mt-2">
                                      <iframe
                                        className="w-full aspect-video rounded border"
                                        src={
                                          row.youtube_url.replace("watch?v=", "embed/") +
                                          "?rel=0"
                                        }
                                      />
                                    </div>
                                  )}
                                  {row.file_url &&
                                    row.content_type === "pdf" &&
                                    previewOpen[row.id] && (
                                      <div className="mt-2">
                                        <iframe
                                          className="w-full h-[400px] rounded border"
                                          src={row.file_url}
                                        />
                                      </div>
                                    )}
                                </div>

                                {/* right: actions */}
                                <div className="flex items-center gap-2 shrink-0">
                                  {/* Primary toggle */}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => togglePrimary(row)}
                                    title={row.is_primary ? "Unset primary" : "Mark as primary"}
                                  >
                                    {row.is_primary ? (
                                      <>
                                        <Star size={14} className="mr-1 text-indigo-600" /> Primary
                                      </>
                                    ) : (
                                      <>
                                        <StarOff size={14} className="mr-1" />
                                      </>
                                    )}
                                  </Button>

                                  {/* Preview toggle */}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => togglePreview(row.id)}
                                    title="Toggle preview"
                                  >
                                    {previewOpen[row.id] ? (
                                      <>
                                        <EyeOff size={14} className="mr-1" />
                                      </>
                                    ) : (
                                      <>
                                        <Eye size={14} className="mr-1" />
                                      </>
                                    )}
                                  </Button>

                                  {/* Open links */}
                                  {row.file_url && (
                                    <a
                                      href={row.file_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-xs text-blue-600 hover:underline flex items-center gap-1"
                                      title="Open file"
                                    >
                                      <ExternalLink size={14} />
                                      View
                                    </a>
                                  )}
                                  {row.youtube_url && (
                                    <a
                                      href={row.youtube_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-xs text-rose-600 hover:underline flex items-center gap-1"
                                      title="Open video"
                                    >
                                      <PlaySquare size={14} />
                                    
                                    </a>
                                  )}

                                  {/* Edit / Save / Cancel */}
                                  {!editRow[row.id] ? (
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => startEdit(row)}
                                    >
                                      Edit
                                    </Button>
                                  ) : (
                                    <>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => saveEdit(row)}
                                      >
                                        Save
                                      </Button>
                                      <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => cancelEdit(row.id)}
                                      >
                                        Cancel
                                      </Button>
                                    </>
                                  )}

{/* 🔄 Reindex single */}
<Button
  variant="outline"
  size="sm"
  onClick={() => handleReindexSingle(row.id)}
  title="Reindex this item"
>
  🔄
</Button>

                                  {/* Delete */}
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleDeleteOne(row)}
                                    className="text-xs text-red-600 hover:bg-red-50 border-red-200"
                                  >
                                    <Trash2 size={14} className="mr-1" />
                                    
                                  </Button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
   {/* 🧠 AI Popup */}
<SendToAIModal
  open={showModal}
  onCloseAction={() => setShowModal(false)}
  selectedResources={selectedItems.map((r) => ({
    id: r.id,
    title: r.title,
    content_type: r.content_type,

    // Safely enforce: string | null
    file_path:
      r.content_type === "youtube"
        ? r.extracted_file_path ?? null
        : r.file_path ?? null,

    storage_path: null,     // ✅ required by type
    file_url: r.file_url ?? null,     

    extracted_text: r.extracted_text ?? null,
    transcript_text: r.transcript_text ?? null,
    extracted_file_path: r.extracted_file_path ?? null,
  }))}
  hierarchyContext={hierarchy}
  onAISendAction={(purpose, prompt, selectedResources, chapterId) => {
    return onAISendAction(purpose, prompt, selectedResources, chapterId);
  }}
/>

    </div>
  );
}
