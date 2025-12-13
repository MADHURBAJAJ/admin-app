// src/modules/courses/api/addGroup.ts

import { supabase } from "@/lib/supabaseClient";
import type { CourseItem } from "../types";

export async function addGroup(levelId: string, name: string): Promise<CourseItem> {
  const { data, error } = await supabase
    .from("groups")
    .insert({
      level_id: levelId,
      group_name: name,
    })
    .select("id, group_name")
    .single();

  if (error) {
    console.error("addGroup error:", error);
    throw error;
  }

  return {
    id: data.id,
    name: data.group_name,
  };
}
