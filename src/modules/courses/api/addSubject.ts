// src/modules/courses/api/addSubject.ts

import { supabase } from "@/lib/supabaseClient";

export async function addSubject(
  levelId: string,
  groupId: string | null,
  paperId: string | null,
  name: string
) {
  const { data, error } = await supabase
    .from("subjects")
    .insert({
      level_id: levelId,
      group_id: groupId,
      paper_id: paperId,
      subject_name: name,
    })
    .select("id, subject_name")
    .single();

  if (error) {
    console.error("addSubject error:", error);
    throw error;
  }

  return {
    id: data.id,
    name: data.subject_name,
  };
}
