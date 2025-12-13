import { supabase } from "@/lib/supabaseClient";

export async function getTreeNodeHierarchy(nodeId: string) {
  if (!nodeId) return null;

  const { data: node } = await supabase
    .from("chapter_tree")
    .select("*")
    .eq("id", nodeId)
    .single();

  if (!node) return null;

  // Load parent(s)
  let subtopic = null;
  let topic = null;

  if (node.parent_id) {
    const { data: parent } = await supabase
      .from("chapter_tree")
      .select("*")
      .eq("id", node.parent_id)
      .single();

    subtopic = parent ?? null;

    if (parent?.parent_id) {
      const { data: top } = await supabase
        .from("chapter_tree")
        .select("*")
        .eq("id", parent.parent_id)
        .single();

      topic = top ?? null;
    }
  }

  // Load siblings
  const { data: siblings } = await supabase
    .from("chapter_tree")
    .select("id, title, node_type")
    .eq("parent_id", node.parent_id);

  return {
    topic: topic ? { id: topic.id, title: topic.title } : null,
    subtopic: subtopic ? { id: subtopic.id, title: subtopic.title } : null,
    node: {
      id: node.id,
      title: node.title,
      summary: node.summary,
    },
    sibling_concepts:
      siblings
        ?.filter((x: any) => x.node_type === "concept" && x.id !== nodeId)
        .map((s: any) => ({ id: s.id, title: s.title })) || [],
  };
}
