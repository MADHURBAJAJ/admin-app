// src/modules/courses/api/addCourse.ts

import { supabase } from "@/lib/supabaseClient";
import type { CourseItem } from "../types";

export async function addCourse(name: string): Promise<CourseItem> {
  const { data, error } = await supabase
    .from("courses")
    .insert({ course_name: name })
    .select("id, course_name")
    .single();

  if (error) {
    console.error("addCourse error:", error);
    throw error;
  }

  return {
    id: data.id,
    name: data.course_name,
  };
}
