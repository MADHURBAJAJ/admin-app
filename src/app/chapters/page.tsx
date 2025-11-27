"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import ChapterForm from "./ChapterForm";
import ChapterList from "./ChapterList";
import AiSuggestionSection from "./AiSuggestionSection";

export default function ChapterPage() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const courseId = searchParams.get("course_id");
  const levelId = searchParams.get("level_id");
  const groupId = searchParams.get("group_id");
  const paperId = searchParams.get("paper_id");

  // FIX HERE ↓↓↓
  const subjectId =
    searchParams.get("subject_id") ??
    searchParams.get("subjectId") ??
    undefined;
  // FIX HERE ↑↑↑

  const [subjectName, setSubjectName] = useState<string>("");
  const [chapters, setChapters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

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

  if (!subjectId) {
  console.error("❌ Missing subject_id in URL");
  return (
    <div className="p-6 text-red-600">
      Missing subject_id. URL must be /chapters?subject_id=UUID
    </div>
  );
}


  return (
    <div className="p-6">
      <button
        onClick={() => router.push("/subjects")}
        className="text-sm text-blue-600 hover:underline mb-3"
      >
        ← Back to Subjects
      </button>

      <h2 className="text-2xl font-semibold mb-4">
        📚 Chapters for {subjectName || "Subject"}
      </h2>

      <AiSuggestionSection
        subjectId={subjectId}
        onChaptersAdded={fetchChapters}
      />

      <ChapterForm
        subjectId={subjectId}
        onChapterAdded={fetchChapters}
      />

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
