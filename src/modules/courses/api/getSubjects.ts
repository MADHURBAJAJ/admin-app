// src/modules/courses/api/getSubjects.ts

import { supabase } from "@/lib/supabaseClient";
import type { CourseItem } from "../types";

export async function getSubjects(
  levelId: string,
  groupId: string | null,
  paperId: string | null
): Promise<CourseItem[]> {
  let query = supabase
    .from("subjects")
    .select("id, subject_name")
    .eq("level_id", levelId);

  if (paperId) {
    query = query.eq("paper_id", paperId);
  } else if (groupId) {
    query = query.eq("group_id", groupId).is("paper_id", null);
  } else {
    query = query.is("group_id", null).is("paper_id", null);
  }

  const { data, error } = await query;

  if (error) {
    console.error("getSubjects error:", error);
    return [];
  }

  return (data ?? []).map((s) => ({
    id: s.id,
    name: s.subject_name,
  }));
}
