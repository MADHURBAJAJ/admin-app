// src/modules/courses/api/getGroups.ts

import { supabase } from "@/lib/supabaseClient";
import type { CourseItem } from "../types";

export async function getGroups(levelId: string): Promise<CourseItem[]> {
  const { data, error } = await supabase
    .from("groups")
    .select("id, group_name")
    .eq("level_id", levelId)
    .order("group_name", { ascending: true });

  if (error) {
    console.error("getGroups error:", error);
    return [];
  }

  return (data ?? []).map((g) => ({
    id: g.id,
    name: g.group_name,
  }));
}
