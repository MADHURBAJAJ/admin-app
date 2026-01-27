SELECT id, paper_id, attempt_label
FROM pyp_papers
WHERE paper_id = 'X'::uuid;import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const maxDuration = 300;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    : null;

type SectionNodeInput = {
  raw_section_id: string;
  heading_text: string;
  heading_level: number;
  full_heading_path: string | null;
  first_chunk_index: number;
};

type TreeNode = SectionNodeInput & { children: TreeNode[] };

async function fetchSectionNodesForChapter(chapterId: string): Promise<{
  contentId: string;
  sections: SectionNodeInput[];
}> {
  if (!supabase) throw new Error("Supabase client not configured");

  const { data: contents, error: contErr } = await supabase
    .from("contents")
    .select("id")
    .eq("chapter_id", chapterId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (contErr || !contents) {
    throw new Error("No contents found for this chapter");
  }

  const contentId = contents.id as string;

  const { data: rows, error: chunkErr } = await supabase
    .from("content_chunks")
    .select(
      "raw_section_id, heading_text, heading_level, full_heading_path, chunk_index"
    )
    .eq("content_id", contentId);

  if (chunkErr) throw chunkErr;
  if (!rows) return { contentId, sections: [] };

  const bySection = new Map<string, SectionNodeInput>();

  for (const row of rows as any[]) {
    const secId = row.raw_section_id;
    if (!secId) continue;

    const existing = bySection.get(secId);
    if (!existing) {
      bySection.set(secId, {
        raw_section_id: secId,
        heading_text: row.heading_text ?? "Untitled",
        heading_level: row.heading_level ?? 1,
        full_heading_path: row.full_heading_path ?? null,
        first_chunk_index: row.chunk_index ?? 0,
      });
    } else {
      existing.first_chunk_index = Math.min(
        existing.first_chunk_index,
        row.chunk_index ?? existing.first_chunk_index
      );
    }
  }

  const sections = Array.from(bySection.values()).sort(
    (a, b) => a.first_chunk_index - b.first_chunk_index
  );

  return { contentId, sections };
}

function buildTreeFromSections(sections: SectionNodeInput[]): TreeNode[] {
  const roots: TreeNode[] = [];
  const stack: TreeNode[] = [];

  for (const sec of sections) {
    const node: TreeNode = { ...sec, children: [] };

    while (
      stack.length &&
      stack[stack.length - 1].heading_level >= node.heading_level
    ) {
      stack.pop();
    }

    const parent = stack[stack.length - 1];

    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }

    stack.push(node);
  }

  return roots;
}

async function writeChapterTreeForChapter(
  chapterId: string,
  roots: TreeNode[]
) {
  if (!supabase) throw new Error("Supabase client not configured");

  const { data: existingNodes, error: fetchErr } = await supabase
    .from("chapter_tree")
    .select("id")
    .eq("chapter_id", chapterId);

  if (!fetchErr && existingNodes?.length) {
    const existingIds = existingNodes.map((n: any) => n.id);
    await supabase.from("chapter_tree").delete().in("id", existingIds);
  }

  const sectionToNodeId = new Map<string, string>();

  async function insertNodeRec(
    node: TreeNode,
    parentId: string | null,
    orderIndex: number,
    parentPath: string | null
  ) {
    const nodePath = parentPath
      ? `${parentPath}/${orderIndex}`
      : `/${orderIndex}`;

    const { data: inserted, error: insErr } = await supabase
      .from("chapter_tree")
      .insert({
        chapter_id: chapterId,
        parent_id: parentId,
        title: node.heading_text,
        // For now, treat all auto-generated nodes as "topic" to satisfy
        // the chapter_tree_node_type_check constraint.
        node_type: "topic",
        node_path: nodePath,
        order_index: orderIndex,
      })
      .select("id")
      .single();

    if (insErr || !inserted)
      throw insErr || new Error("Failed to insert chapter_tree node");

    const nodeId = (inserted as any).id as string;
    sectionToNodeId.set(node.raw_section_id, nodeId);

    for (let i = 0; i < node.children.length; i++) {
      await insertNodeRec(node.children[i], nodeId, i, nodePath);
    }
  }

  for (let i = 0; i < roots.length; i++) {
    await insertNodeRec(roots[i], null, i, null);
  }

  for (const [rawSectionId, nodeId] of sectionToNodeId.entries()) {
    await supabase
      .from("content_chunks")
      .update({ node_id: nodeId })
      .eq("raw_section_id", rawSectionId);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { chapterId } = await req.json();

    if (!chapterId) {
      return NextResponse.json(
        { error: "chapterId is required" },
        { status: 400 }
      );
    }

    const { sections } = await fetchSectionNodesForChapter(chapterId);
    const roots = buildTreeFromSections(sections);
    await writeChapterTreeForChapter(chapterId, roots);

    return NextResponse.json({ success: true, chapterId }, { status: 200 });
  } catch (err: any) {
    console.error("❌ ingestion/run error:", err);
    return NextResponse.json(
      { error: err.message || "Internal error" },
      { status: 500 }
    );
  }
}
