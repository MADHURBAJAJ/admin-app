"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function ChapterForm({
  subjectId,
  paperId,
  onChapterAddedAction,
}: {
  subjectId: string | null;
  paperId: string | null;
  onChapterAddedAction: () => void | Promise<void>;
}) {
  const [chapterName, setChapterName] = useState("");
  const [chapterNumber, setChapterNumber] = useState<number | undefined>();
  const [loading, setLoading] = useState(false);

  const addChapter = async () => {
    if (!chapterName.trim()) return alert("⚠️ Please enter a chapter name.");

    // Guard against invalid dual assignment
    if (subjectId && paperId) {
      alert("❌ Invalid route: Both subject_id and paper_id exist.");
      return;
    }

    // Require at least one valid parent
    if (!subjectId && !paperId) {
      alert("❌ Cannot add chapter: missing subject or paper.");
      return;
    }

    setLoading(true);

    try {
      const isSubjectMode = !!subjectId;
      const parentField = isSubjectMode ? "subject_id" : "paper_id";
      const parentValue = isSubjectMode ? subjectId : paperId;

      // Duplicate check
      const { data: existing } = await supabase
        .from("chapters")
        .select("id")
        .eq(parentField, parentValue)
        .eq("chapter_name", chapterName.trim())
        .maybeSingle();

      if (existing) {
        alert("⚠️ Chapter with this name already exists under this parent.");
        setLoading(false);
        return;
      }

      // Numbering
      let finalNumber = chapterNumber;
      if (!finalNumber) {
        const { data: last } = await supabase
          .from("chapters")
          .select("chapter_number")
          .eq(parentField, parentValue)
          .order("chapter_number", { ascending: false })
          .limit(1);

        finalNumber = (last?.[0]?.chapter_number || 0) + 1;
      }

      // Insert payload
      const insertBody = {
        chapter_name: chapterName.trim(),
        chapter_number: finalNumber,
        parent_id: null,
        level: 0,
        subject_id: subjectId || null,
        paper_id: paperId || null,
      };

      const { error } = await supabase.from("chapters").insert([insertBody]);

      if (error) {
        console.error("Insert error:", error);
        alert("❌ Failed to add chapter: " + error.message);
      } else {
        setChapterName("");
        setChapterNumber(undefined);
        await onChapterAddedAction();
        alert("✅ Chapter added successfully!");
      }
    } catch (err) {
      console.error("Unexpected error:", err);
      alert("❌ Something went wrong while adding the chapter.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-3 mb-6 items-center">
      <input
        className="border px-3 py-2 rounded w-full sm:w-1/2 focus:ring-2 focus:ring-blue-300 outline-none"
        placeholder="Enter chapter name"
        value={chapterName}
        onChange={(e) => setChapterName(e.target.value)}
        disabled={loading}
      />

      <input
        className="border px-3 py-2 rounded w-24 focus:ring-2 focus:ring-blue-300 outline-none"
        type="number"
        placeholder="No."
        value={chapterNumber || ""}
        onChange={(e) =>
          setChapterNumber(e.target.value ? Number(e.target.value) : undefined)
        }
        disabled={loading}
      />

      <button
        onClick={addChapter}
        disabled={loading}
        className={`px-4 py-2 rounded text-white text-sm font-medium transition ${
          loading
            ? "bg-blue-300 cursor-not-allowed"
            : "bg-blue-600 hover:bg-blue-700"
        }`}
      >
        {loading ? "⏳ Adding..." : "➕ Add Chapter"}
      </button>
    </div>
  );
}
