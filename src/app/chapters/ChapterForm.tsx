"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export default function ChapterForm({
  subjectId,
  onChapterAdded,
}: {
  subjectId: string;
  onChapterAdded: () => void;
}) {
  const [chapterName, setChapterName] = useState("");
  const [chapterNumber, setChapterNumber] = useState<number | undefined>();
  const [loading, setLoading] = useState(false);

  const addChapter = async () => {
    if (!chapterName.trim()) return alert("⚠️ Please enter a chapter name.");
    setLoading(true);

    try {
      // 🧠 Check if chapter already exists under same subject
      const { data: existing } = await supabase
        .from("chapters")
        .select("id")
        .eq("subject_id", subjectId)
        .eq("chapter_name", chapterName.trim())
        .maybeSingle();

      if (existing) {
        alert("⚠️ A chapter with this name already exists for this subject.");
        setLoading(false);
        return;
      }

      // 🔢 Auto-assign next chapter number if not given
      let finalNumber = chapterNumber;
      if (!finalNumber) {
        const { data: last } = await supabase
          .from("chapters")
          .select("chapter_number")
          .eq("subject_id", subjectId)
          .order("chapter_number", { ascending: false })
          .limit(1);
        finalNumber = (last?.[0]?.chapter_number || 0) + 1;
      }

      const { error } = await supabase.from("chapters").insert([
        {
          subject_id: subjectId,
          chapter_name: chapterName.trim(),
          chapter_number: finalNumber,
          parent_id: null, // top-level by default
          level: 0,
        },
      ]);

      if (error) {
        console.error("Error inserting chapter:", error);
        if (error.code === "23505") {
          alert("⚠️ Duplicate chapter. A chapter with this name already exists.");
        } else {
          alert("❌ Error adding chapter: " + (error.message || "Unknown error"));
        }
      } else {
        setChapterName("");
        setChapterNumber(undefined);
        onChapterAdded();
        alert("✅ Chapter added successfully!");
      }
    } catch (err: any) {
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
