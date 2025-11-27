import { supabase } from "@/lib/supabaseClient";
import ConceptContentEditorClient from "./ConceptContentEditorClient";

export default async function ConceptContentEditorPage(props: {
  params: Promise<{ conceptId: string }>;
  searchParams: Promise<{ chapter_id?: string }>;
}) {
  // Unwrap both promises
  const { conceptId } = await props.params;
  const { chapter_id: chapterId } = await props.searchParams;

  // Load the concept
  const { data: concept, error: conceptError } = await supabase
    .from("chapter_tree")
    .select("*")
    .eq("id", conceptId)
    .single();

  if (conceptError || !concept) {
    return (
      <div className="p-6 text-red-600">
        Error: Concept not found.
      </div>
    );
  }

  // Load contents
  const { data: contents } = await supabase
    .from("concept_contents")
    .select("*")
    .eq("concept_id", conceptId)
    .order("order_index", { ascending: true });

  return (
    <div className="p-6">
      <ConceptContentEditorClient
        concept={concept}
        contents={contents || []}
        conceptId={conceptId}
        chapterId={chapterId}
      />
    </div>
  );
}
