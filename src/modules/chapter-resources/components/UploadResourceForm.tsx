"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { getHierarchyByChapter } from "@/modules/chapter-resources/services/getHierarchyByChapter";

type UploadResourceFormProps = {
  chapterId: string;
  onUploadedAction: () => void;
};

export default function UploadResourceForm({
  chapterId,
  onUploadedAction,
}: UploadResourceFormProps) {
  /* ================================
        STATE
  ================================ */
  const [deliveryMethod, setDeliveryMethod] = useState<
    "" | "pdf" | "youtube" | "external_link"
  >("");

  const [resourceType, setResourceType] = useState<string>("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<FileList | null>(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [externalLink, setExternalLink] = useState("");
  const [uploading, setUploading] = useState(false);

  const [createGroup, setCreateGroup] = useState(true);
  const [groupTitle, setGroupTitle] = useState("");
  const [existingGroupId, setExistingGroupId] = useState<string | null>(null);

  const [chapterHierarchy, setChapterHierarchy] = useState<any>(null);
  const [existingGroups, setExistingGroups] = useState<
    { id: string | null; title: string }[]
  >([]);

  /* ================================
        RESOURCE TYPE OPTIONS
  ================================ */

  const RESOURCE_TYPES = [
    { value: "icai_module", label: "📘 ICAI Study Module" },
    { value: "rtp", label: "🟦 RTP" },
    { value: "mtp", label: "🟩 MTP" },
    { value: "past_paper", label: "📚 Past Year Paper" },

    { value: "teacher_notes", label: "👨‍🏫 Teacher Notes" },
    { value: "summary_notes", label: "📝 Summary / Revision Notes" },
    { value: "extra_questions", label: "➕ Extra Practice Questions" },

    { value: "yt_teaching", label: "🎥 YouTube – Full Lecture" },
    { value: "yt_revision", label: "⚡ YouTube – Revision / Marathon" },
    { value: "yt_questions", label: "🧮 YouTube – Question Solving" },
    { value: "yt_concept_clip", label: "🎬 YouTube – Concept Clip" },

    { value: "class_transcript", label: "🎤 Class Transcript" },
    { value: "youtube_transcript", label: "🎥 YouTube Transcript (Auto)" },

    { value: "other", label: "📦 Other Resource" },
  ];

  /* ================================
        LOAD HIERARCHY
  ================================ */

  useEffect(() => {
    const loadHierarchy = async () => {
      if (!chapterId) return;
      const h = await getHierarchyByChapter(chapterId);
      setChapterHierarchy(h);
    };
    loadHierarchy();
  }, [chapterId]);

  /* ================================
        LOAD EXISTING GROUPS
  ================================ */

  useEffect(() => {
    const fetchGroups = async () => {
      if (!chapterId) return;
      const { data } = await supabase
        .from("contents")
        .select("resource_group_id, resource_group_title")
        .eq("chapter_id", chapterId)
        .not("resource_group_id", "is", null);

      const uniqMap = new Map<string, string>();
      (data || []).forEach((r: any) => {
        if (r.resource_group_id) {
          uniqMap.set(
            r.resource_group_id,
            r.resource_group_title || "Untitled Group"
          );
        }
      });

      setExistingGroups(
        Array.from(uniqMap.entries()).map(([id, title]) => ({ id, title }))
      );
    };
    fetchGroups();
  }, [chapterId, uploading]);

  /* ================================
        HANDLE UPLOAD
  ================================ */

  const handleUpload = async () => {
    if (!deliveryMethod) {
      toast.error("Select a delivery method.");
      return;
    }

    if (!resourceType) {
      toast.error("Select resource type.");
      return;
    }

    const wantsFile = deliveryMethod === "pdf";

    if (wantsFile) {
      if (!files || files.length === 0) {
        toast.error("Upload at least one file.");
        return;
      }
      if (files.length > 5) {
        toast.error("Max 5 files allowed.");
        return;
      }
    }

    if (deliveryMethod === "youtube" && !youtubeUrl.trim()) {
      toast.error("Enter YouTube URL.");
      return;
    }

    if (deliveryMethod === "external_link" && !externalLink.trim()) {
      toast.error("Enter external link.");
      return;
    }

    setUploading(true);

    try {
      /* -----------------------------
          GROUP LOGIC
      ----------------------------- */
      let finalGroupId: string | null = null;
      let finalGroupTitle: string | null = null;

      if (createGroup && wantsFile && files && files.length > 1) {
        finalGroupId = crypto.randomUUID();
        finalGroupTitle =
          groupTitle.trim() || `Auto Group – ${new Date().toLocaleString()}`;

        const { error: gErr } = await supabase
          .from("content_resource_groups")
          .insert({
            id: finalGroupId,
            title: finalGroupTitle,
            chapter_id: chapterId,
            created_at: new Date().toISOString(),
          });

        if (gErr) throw gErr;
      }

      if (!createGroup && existingGroupId) {
        finalGroupId = existingGroupId;
        finalGroupTitle =
          existingGroups.find((g) => g.id === existingGroupId)?.title || null;
      }

      /* -----------------------------
          BASE PAYLOAD
      ----------------------------- */

      const basePayload = {
        chapter_id: chapterId,
        subject_id: chapterHierarchy?.subject?.id || null,
        paper_id: chapterHierarchy?.paper?.id || null,
        group_id: chapterHierarchy?.group?.id || null,
        level_id: chapterHierarchy?.level?.id || null,
        course_id: chapterHierarchy?.course?.id || null,

        content_type: deliveryMethod, // "pdf" | "youtube" | "external_link"
        resource_type: resourceType, // "icai_module", "rtp", "yt_teaching", etc.

        description: description || null,
        resource_group_id: finalGroupId,
        resource_group_title: finalGroupTitle,
        is_primary: false,
        tags: [],
      };

      const inserts: any[] = [];

      /* -----------------------------
          FILE UPLOAD MODE (PDF / FILE)
      ----------------------------- */

      if (wantsFile && files) {
        for (const file of Array.from(files)) {
          const safe = file.name.replace(/\s+/g, "_").replace(/[^\w.-]/g, "");
          const unique = `${Date.now()}-${Math.random()
            .toString(36)
            .substring(2)}-${safe}`;
          const path = `${chapterId}/${unique}`;

          const { error: uErr } = await supabase.storage
            .from("chapter_contents")
            .upload(path, file);

          if (uErr) throw uErr;

          const { data: pub } = supabase.storage
            .from("chapter_contents")
            .getPublicUrl(path);

          inserts.push({
            ...basePayload,
            title: title || file.name,
            file_path: path,
            file_url: pub.publicUrl,
            youtube_url: null,
            external_link: null,
          });
        }
      }

      /* -----------------------------
          YOUTUBE MODE
      ----------------------------- */

      if (deliveryMethod === "youtube") {
        inserts.push({
          ...basePayload,
          title: title || "YouTube Resource",
          file_path: null,
          file_url: null,
          youtube_url: youtubeUrl.trim(),
          external_link: null,
        });
      }

      /* -----------------------------
          EXTERNAL LINK MODE
      ----------------------------- */

      if (deliveryMethod === "external_link") {
        inserts.push({
          ...basePayload,
          title: title || "External Link",
          file_path: null,
          file_url: null,
          youtube_url: null,
          external_link: externalLink.trim(),
        });
      }

      if (!inserts.length) {
        toast.error("Nothing to upload.");
        return;
      }

      /* -----------------------------
          INSERT ALL RESOURCES
      ----------------------------- */

      const { data: inserted, error: insertErr } = await supabase
        .from("contents")
        .insert(inserts)
        .select("*")


      if (insertErr) throw insertErr;

      /* -----------------------------
         AUTO FETCH YOUTUBE TRANSCRIPT
      ----------------------------- */

      if (deliveryMethod === "youtube" && inserted) {
        try {
          for (const item of inserted) {
            if (!item.youtube_url) continue;
            await fetch("/api/fetch-transcript", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                youtube_url: item.youtube_url,
                content_id: item.id,
              }),
            });
          }
        } catch (err) {
          console.error("Transcript auto-fetch failed:", err);
        }
      }

      /* -----------------------------
         AUTO PARSE PDF (OCR / TEXT)
      ----------------------------- */

      /* ---------------------------------------------------------
   AUTO-PARSE PDF (client → /api/parse-pdf)
--------------------------------------------------------- */
/* ---------------------------------------------------------
   AUTO-PARSE PDF (client → /api/parse-pdf)
--------------------------------------------------------- */
if (deliveryMethod === "pdf" && inserted) {
  console.log("🟦 Raw inserted rows from Supabase:", inserted);

  try {
    for (const item of inserted) {
      console.log("➡️ Checking inserted item:", item);

      if (!item.file_url) {
        console.warn("❌ No file_url found for inserted PDF:", item);
        continue;
      }

      const isPdf =
        item.file_url.toLowerCase().includes(".pdf") ||
        item.file_url.toLowerCase().includes("application/pdf");

      console.log("📝 Is PDF?", isPdf);

      if (!isPdf) {
        console.warn("⚠️ Skipping non-PDF file:", item.file_url);
        continue;
      }

      // 1) Parse PDF via Document AI (existing behaviour)
      const parseRes = await fetch("/api/parse-pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content_id: item.id,
          file_url: item.file_url,
          chapter_id: chapterId,
        }),
      });

      console.log("📡 parse-pdf response:", parseRes.status);

      if (!parseRes.ok) {
        console.error("❌ PDF parse failed for:", item.id);
        continue; // don't try tree if parse failed
      }

      // 2) IF this is ICAI Study Module → auto-generate chapter tree
      if (resourceType === "icai_module") {
        try {
          console.log(
            "🌳 Triggering ICAI chapter tree generation for",
            item.id
          );

          const treeRes = await fetch("/api/icai/chapter-tree", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
             chapter_id: chapterId,
             content_id: item.id,
           }),

          });

          console.log("📡 icai/chapter-tree response:", treeRes.status);

          if (!treeRes.ok) {
            const errJson = await treeRes.json().catch(() => ({}));
            console.error(
              "❌ ICAI chapter tree generation failed:",
              errJson
            );
          } else {
            console.log("✅ ICAI chapter tree generated for", item.id);
          }
        } catch (err) {
          console.error("🔥 Failed to call /api/icai/chapter-tree:", err);
        }
      }
    }
  } catch (err) {
    console.error("🔥 PDF auto-parse trigger failed:", err);
  }
}


      toast.success(`Uploaded ${inserts.length} resource(s) successfully.`);

      // reset
      setTitle("");
      setDescription("");
      setFiles(null);
      setYoutubeUrl("");
      setExternalLink("");
      setDeliveryMethod("");
      setResourceType("");
      setGroupTitle("");
      setCreateGroup(true);
      setExistingGroupId(null);

      setTimeout(() => onUploadedAction(), 300);
    } catch (err: any) {
      console.error(err);
      toast.error("Upload failed: " + (err?.message || "Unknown error"));
    } finally {
      setUploading(false);
    }
  };

  /* ================================
        RENDER UI
  ================================ */

  return (
    <div className="p-5 border rounded-xl bg-white shadow-sm space-y-4">
      <h3 className="text-lg font-semibold">Add New Resource</h3>

      {/* Delivery Method */}
      <div className="space-y-1">
        <label className="text-sm font-medium">Delivery Method</label>
        <select
          className="border rounded px-3 py-2 text-sm w-full"
          value={deliveryMethod}
          onChange={(e) => setDeliveryMethod(e.target.value as any)}
        >
          <option value="">Select delivery method…</option>
          <option value="pdf">📁 Upload File (PDF / Docs)</option>
          <option value="youtube">🎥 YouTube URL</option>
          <option value="external_link">🔗 External Link</option>
        </select>
      </div>

      {/* Resource Type */}
      <div className="space-y-1">
        <label className="text-sm font-medium">Resource Type</label>
        <select
          className="border rounded px-3 py-2 text-sm w-full"
          value={resourceType}
          onChange={(e) => setResourceType(e.target.value)}
        >
          <option value="">Select resource type…</option>
          {RESOURCE_TYPES.map((rt) => (
            <option key={rt.value} value={rt.value}>
              {rt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Title + Description */}
      <Input
        placeholder="Title (optional)"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />

      <Textarea
        placeholder="Description (optional)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      {/* Grouping */}
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={createGroup}
          onChange={(e) => setCreateGroup(e.target.checked)}
        />
        <label className="text-sm">Create new group</label>

        {!createGroup && (
          <select
            className="border rounded px-2 py-1 text-sm"
            value={existingGroupId || ""}
            onChange={(e) => setExistingGroupId(e.target.value || null)}
          >
            <option value="">Select existing group…</option>
            {existingGroups.map((g) => (
              <option key={g.id} value={g.id!}>
                {g.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {createGroup && (
        <Input
          placeholder="Group title (optional)"
          value={groupTitle}
          onChange={(e) => setGroupTitle(e.target.value)}
        />
      )}

      {/* Inputs based on delivery method */}
      {deliveryMethod === "pdf" && (
        <Input
          type="file"
          multiple
          onChange={(e) => setFiles(e.target.files)}
        />
      )}

      {deliveryMethod === "youtube" && (
        <Input
          placeholder="YouTube URL"
          value={youtubeUrl}
          onChange={(e) => setYoutubeUrl(e.target.value)}
        />
      )}

      {deliveryMethod === "external_link" && (
        <Input
          placeholder="External Link"
          value={externalLink}
          onChange={(e) => setExternalLink(e.target.value)}
        />
      )}

      <Button
        onClick={handleUpload}
        disabled={uploading}
        className="w-full bg-linear-to-r from-indigo-500 to-purple-500 text-white"
      >
        {uploading ? "Uploading…" : "Upload Resource"}
      </Button>
    </div>
  );
}
