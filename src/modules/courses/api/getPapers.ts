// src/modules/courses/api/getPapers.ts

import { supabase } from "@/lib/supabaseClient";
import type { CourseItem } from "../types";

export async function getPapers(
  levelId: string,
  groupId: string | null
): Promise<CourseItem[]> {
  let query = supabase
    .from("papers")
    .select("id, paper_number, paper_title")
    .eq("level_id", levelId);

  if (groupId) {
    query = query.eq("group_id", groupId);
  } else {
    query = query.is("group_id", null);
  }

  const { data, error } = await query;

  if (error) {
    console.error("getPapers error:", error);
    return [];
  }

  return (data ?? []).map((p) => ({
    id: p.id,
    name: `${p.paper_number ?? ""} ${p.paper_title ?? ""}`.trim() || p.paper_title || "Untitled Paper",
  }));
}
