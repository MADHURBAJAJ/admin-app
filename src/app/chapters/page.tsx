"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import ChapterForm from "./ChapterForm";
import ChapterList from "./ChapterList";
import AiSuggestionSection from "./AiSuggestionSection";

/* ------------------ MAIN CHAPTER PAGE ------------------ */
export default function ChapterPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const courseId = searchParams.get("course_id");
const levelId = searchParams.get("level_id");
const groupId = searchParams.get("group_id");
const paperId = searchParams.get("paper_id");
const subjectId = searchParams.get("subject_id");


  const [subjectName, setSubjectName] = useState<string>("");
  const [chapters, setChapters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  

  // ✅ Fetch chapters
  const fetchChapters = async () => {
    if (!subjectId) return;

    setLoading(true);
    const { data, error } = await supabase
      .from("chapters")
      .select("*")
      .eq("subject_id", subjectId)
      .order("chapter_number", { ascending: true });

    if (error) console.error("Error fetching chapters:", error.message || error);
    else setChapters(data || []);
    setLoading(false);
  };

  // ✅ Fetch subject name for header
  const fetchSubjectName = async () => {
    if (!subjectId) return;
    const { data } = await supabase
      .from("subjects")
      .select("subject_name")
      .eq("id", subjectId)
      .single();
    if (data) setSubjectName(data.subject_name);
  };

  useEffect(() => {
    fetchChapters();
    fetchSubjectName();
  }, [subjectId]);

  if (!subjectId)
    return <div className="p-6 text-gray-600">Loading subject...</div>;

  return (
    <div className="p-6">
      {/* 🔙 Back navigation */}
      <button
        onClick={() => router.push("/subjects")}
        className="text-sm text-blue-600 hover:underline mb-3"
      >
        ← Back to Subjects
      </button>

      {/* 🧾 Header */}
      <h2 className="text-2xl font-semibold mb-4">
        📚 Chapters for {subjectName || "Subject"}
      </h2>

      {/* ✨ AI Suggestion Box */}
      <AiSuggestionSection subjectId={subjectId} onChaptersAdded={fetchChapters} />

      {/* 📝 Manual Add Chapter Form */}
      <ChapterForm subjectId={subjectId} onChapterAdded={fetchChapters} />

      {/* 📋 Chapter List */}
      {loading ? (
        <p className="text-gray-500 mt-4">Loading chapters...</p>
      ) : (
       <ChapterList
  chapters={chapters}
  refreshAction={fetchChapters}
  courseId={courseId}
  levelId={levelId}
  groupId={groupId}
  paperId={paperId}
  subjectId={subjectId}
/>

       )}
    </div>
  );
}
