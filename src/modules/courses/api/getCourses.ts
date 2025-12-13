// src/modules/courses/api/getCourses.ts

import { supabase } from "@/lib/supabaseClient";
import type { CourseItem } from "../types";

export async function getCourses(): Promise<CourseItem[]> {
  const { data, error } = await supabase
    .from("courses")
    .select("id, course_name")
    .order("course_name", { ascending: true });

  if (error) {
    console.error("getCourses error:", error);
    return [];
  }

  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.course_name,
  }));
}
