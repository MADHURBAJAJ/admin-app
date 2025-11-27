// src/lib/getTreeNodeHierarchy.ts
import { supabase } from "@/lib/supabaseClient";

type TreeNode = {
  id: string;
  chapter_id: string;
  parent_id: string | null;
  node_type: "topic" | "subtopic" | "concept";
  title: string;
  summary: string | null;
};

export type TreeHierarchy = {
  topic: { id: string; title: string } | null;
  subtopic: { id: string; title: string } | null;
  concept: { id: string; title: string; summary: string | null } | null;
  sibling_concepts: { id: string; title: string }[];
};

export async function getTreeNodeHierarchy(
  conceptId: string
): Promise<TreeHierarchy | null> {
  if (!conceptId) return null;

  // 1️⃣ Load the concept node
  const { data: concept, error: conceptErr } = await supabase
    .from("chapter_tree")
    .select("*")
    .eq("id", conceptId)
    .maybeSingle<TreeNode>();

  if (conceptErr || !concept) {
    console.error("❌ Concept not found or error:", conceptErr);
    return null;
  }

  if (concept.node_type !== "concept") {
    console.warn("⚠️ getTreeNodeHierarchy called with non-concept node:", concept);
  }

  // 2️⃣ Load subtopic (parent of concept)
  let subtopic: TreeNode | null = null;
  if (concept.parent_id) {
    const { data: sub, error: subErr } = await supabase
      .from("chapter_tree")
      .select("*")
      .eq("id", concept.parent_id)
      .maybeSingle<TreeNode>();

    if (subErr) {
      console.error("❌ Subtopic lookup error:", subErr);
    } else {
      subtopic = sub;
    }
  }

  // 3️⃣ Load topic (parent of subtopic)
  let topic: TreeNode | null = null;
  if (subtopic?.parent_id) {
    const { data: top, error: topErr } = await supabase
      .from("chapter_tree")
      .select("*")
      .eq("id", subtopic.parent_id)
      .maybeSingle<TreeNode>();

    if (topErr) {
      console.error("❌ Topic lookup error:", topErr);
    } else {
      topic = top;
    }
  }

  // 4️⃣ Sibling concepts under same subtopic
  let siblings: { id: string; title: string }[] = [];

  if (concept.parent_id) {
    const { data: sibs, error: sibErr } = await supabase
      .from("chapter_tree")
      .select("id, title, node_type, parent_id")
      .eq("parent_id", concept.parent_id);

    if (sibErr) {
      console.error("❌ Sibling lookup error:", sibErr);
    } else if (sibs) {
      siblings = sibs
        .filter((n: any) => n.node_type === "concept" && n.id !== concept.id)
        .map((n: any) => ({ id: n.id, title: n.title }));
    }
  }

  return {
    topic: topic
      ? { id: topic.id, title: topic.title }
      : null,
    subtopic: subtopic
      ? { id: subtopic.id, title: subtopic.title }
      : null,
    concept: concept
      ? {
          id: concept.id,
          title: concept.title,
          summary: concept.summary,
        }
      : null,
    sibling_concepts: siblings,
  };
}
