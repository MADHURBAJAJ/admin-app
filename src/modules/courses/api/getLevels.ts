// src/modules/courses/api/getLevels.ts

import { supabase } from "@/lib/supabaseClient";
import type { LevelItem } from "../types";

export async function getLevels(courseId: string): Promise<LevelItem[]> {
  const { data, error } = await supabase
    .from("levels")
    .select("id, level_name, has_groups, has_papers, has_subjects")
    .eq("course_id", courseId)
    .order("level_order", { ascending: true });

  if (error) {
    console.error("getLevels error:", error);
    return [];
  }

  return (data ?? []).map((lvl) => ({
    id: lvl.id,
    name: lvl.level_name,
    flags: {
      has_groups: lvl.has_groups ?? false,
      has_papers: lvl.has_papers ?? false,
      has_subjects: lvl.has_subjects ?? false,
    },
  }));
}
