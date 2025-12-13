import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";

/* -----------------------------
   helper: build nested tree
------------------------------ */
function buildNestedTree(flatList: any[]) {
  const map: Record<string, any> = {};
  const roots: any[] = [];

  // 1. Map every node by id
  flatList.forEach((node) => {
    map[node.id] = { ...node, children: [] };
  });

  // 2. Attach children to parents
  flatList.forEach((node) => {
    if (node.parent_id) {
      if (map[node.parent_id]) {
        map[node.parent_id].children.push(map[node.id]);
      }
    } else {
      // parent_id = null → root (Topic)
      roots.push(map[node.id]);
    }
  });

  // 3. Sort children by order_no (important for student UI)
  const sortNodes = (nodes: any[]) => {
    nodes.sort((a, b) => (a.order_no || 0) - (b.order_no || 0));
    nodes.forEach((child) => sortNodes(child.children));
  };

  sortNodes(roots);

  return roots;
}

/* --------------------------------
   API: GET Nested Chapter Tree
--------------------------------- */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const chapterId = searchParams.get("chapter_id");

  if (!chapterId) {
    return NextResponse.json(
      { error: "chapter_id missing" },
      { status: 400 }
    );
  }

  // 1. Fetch all nodes for this chapter from Supabase
  const { data, error } = await supabase
    .from("chapter_tree")
    .select(
      "id, title, summary, node_type, parent_id, order_no, chapter_id"
    )
    .eq("chapter_id", chapterId)
    .order("order_no");

  if (error) {
    console.error("❌ Error fetching chapter tree:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data || data.length === 0) {
    return NextResponse.json(
      { error: "No tree data found for this chapter." },
      { status: 404 }
    );
  }

  // 2. Convert flat list → nested structure
  const nestedTree = buildNestedTree(data);

  // 3. Return nested JSON
  return NextResponse.json(nestedTree);
}
