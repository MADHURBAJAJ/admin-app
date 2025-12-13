"use client";

import { useRouter } from "next/navigation";
import { useChapters } from "@/modules/chapters/list/hooks/useChapters";

import ChapterList from "@/modules/chapters/list/components/ChapterList";
import ChapterForm from "@/modules/chapters/list/components/ChapterForm";
import AiSuggestionSection from "@/modules/chapters/list/components/AiSuggestionSection";

import ChapterSelectionSheet from "@/modules/chapters/list/components/ChapterSelectionSheet";


export default function ChaptersPageClient() {
  const router = useRouter();

  const {
    mode,
    courseId,
    levelId,
    groupId,
    paperId,
    subjectId,

    parentName,
    chapters,
    loading,

    refresh,
  } = useChapters();

  /* --------------------------
      VALIDATION
  ---------------------------*/
    if (!mode) {
    // Opened directly from dashboard (no paper / subject in URL)
    return (
      <div className="p-6">
        <h2 className="text-xl font-semibold mb-2">Chapters</h2>
        <p className="text-sm text-gray-500 mb-4">
          Select the Course / Level / Paper or Subject to manage chapters.
        </p>
        <ChapterSelectionSheet />
      </div>
    );
  }


  /* --------------------------
      TITLE LABEL
  ---------------------------*/
  const titleLabel = mode === "subject" ? parentName || "Subject" : parentName || "Paper";

  /* --------------------------
      BACK BUTTON
  ---------------------------*/
  const handleBack = () => {
    router.push("/subjects");
  };

  /* --------------------------
      RENDER
  ---------------------------*/
  return (
    <div className="p-6">
      <button
        onClick={handleBack}
        className="text-sm text-blue-600 hover:underline mb-3"
      >
        ← Back
      </button>

      <h2 className="text-2xl font-semibold mb-4">
        📚 Chapters for {titleLabel}
      </h2>

      <AiSuggestionSection
        subjectId={subjectId}
        paperId={paperId}
        onChaptersAddedAction={refresh}
      />

      <ChapterForm
        subjectId={subjectId}
        paperId={paperId}
        onChapterAddedAction={refresh}
      />

      {loading ? (
        <p className="text-gray-500 mt-4">Loading chapters...</p>
      ) : (
        <ChapterList
          chapters={chapters}
          refreshAction={refresh}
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
