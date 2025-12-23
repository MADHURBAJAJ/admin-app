import { supabase } from "@/lib/supabaseClient";
import { TreeEditor } from "../components";

export default async function TreePage(props: {
  searchParams: Promise<{
    chapter_id?: string;
    chapter_name?: string;
    subject_id?: string;
    subjectId?: string;
    paper_id?: string;
  }>;
}) {
  const searchParams = await props.searchParams;

  const chapterId = searchParams.chapter_id;

  if (!chapterId) {
    return (
      <div className="p-6 text-center text-red-600 font-semibold">
        Missing chapter_id in URL.
      </div>
    );
  }

  let subjectId =
    searchParams.subject_id ??
    searchParams.subjectId ??
    undefined;

  let chapterName = searchParams.chapter_name ?? undefined;
  let paperId = searchParams.paper_id ?? undefined;

  // 🔥 FALLBACK RESOLUTION
  if (!subjectId || !chapterName || !paperId) {
    const { data, error } = await supabase
      .from("chapters")
      .select(`
        chapter_name,
        subject_id,
        subjects (
          id,
          paper_id
        )
      `)
      .eq("id", chapterId)
      .single();

    if (error || !data) {
      console.error("Error resolving chapter context:", error);
      return (
        <div className="p-6 text-center text-red-600 font-semibold">
          Error resolving chapter context.
        </div>
      );
    }

    chapterName = chapterName ?? data.chapter_name;
    subjectId = subjectId ?? data.subject_id ?? undefined;
    paperId =
  paperId ??
  data.subjects?.[0]?.paper_id ??
  undefined;

  }

  console.log("TREE CONTEXT RESOLVED", {
  chapterId,
  chapterName,
  subjectId,
  paperId,
});


  return (
    <div className="p-4">
      <TreeEditor
        chapterId={chapterId}
        chapterName={chapterName}
        subjectId={subjectId}
        paperId={paperId}   // 👈 IMPORTANT for breadcrumb fallback
      />
    </div>
  );
}
