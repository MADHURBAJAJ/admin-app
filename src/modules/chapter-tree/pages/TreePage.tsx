import { supabase } from "@/lib/supabaseClient";
import { TreeEditor } from "../components";

export default async function TreePage(props: {
  searchParams: Promise<{
    chapter_id?: string;
    chapter_name?: string;
    subject_id?: string;
    subjectId?: string;
  }>;
}) {
  const searchParams = await props.searchParams;

  // 🔥 DEBUG LOGS
  console.log("TREE PAGE PARAMS:", searchParams);
  console.log("subject_id:", searchParams.subject_id);
  console.log("subjectId:", searchParams.subjectId);

  const chapterId = searchParams.chapter_id;

  // FIX: Always return string or undefined (never null)
  const subjectId =
    searchParams.subject_id ??
    searchParams.subjectId ??
    undefined;

  if (!chapterId) {
    return (
      <div className="p-6 text-center text-red-600 font-semibold">
        Missing chapter_id in URL.
      </div>
    );
  }

  let chapterName = searchParams.chapter_name;

  if (!chapterName) {
    const { data, error } = await supabase
      .from("chapters")
      .select("chapter_name")
      .eq("id", chapterId)
      .single();

    if (error) {
      console.error("Error loading chapter:", error);
      return (
        <div className="p-6 text-center text-red-600 font-semibold">
          Error loading chapter.
        </div>
      );
    }

    chapterName = data?.chapter_name ?? undefined;
  }

  return (
    <div className="p-4">
      <TreeEditor
        chapterId={chapterId}
        chapterName={chapterName}
        subjectId={subjectId} // TS SAFE
      />
    </div>
  );
}
