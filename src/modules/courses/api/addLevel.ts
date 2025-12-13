// src/modules/courses/api/addLevel.ts

import { supabase } from "@/lib/supabaseClient";
import type { LevelFlags, LevelItem } from "../types";

export async function addLevel(
  courseId: string,
  name: string,
  flags: LevelFlags
): Promise<LevelItem> {
  const { data, error } = await supabase
    .from("levels")
    .insert({
      course_id: courseId,
      level_name: name,
      has_groups: flags.has_groups,
      has_papers: flags.has_papers,
      has_subjects: flags.has_subjects,
    })
    .select("id, level_name, has_groups, has_papers, has_subjects")
    .single();

  if (error) {
    console.error("addLevel error:", error);
    throw error;
  }

  return {
    id: data.id,
    name: data.level_name,
    flags: {
      has_groups: data.has_groups ?? false,
      has_papers: data.has_papers ?? false,
      has_subjects: data.has_subjects ?? false,
    },
  };
}
