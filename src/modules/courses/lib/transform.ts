// src/modules/courses/lib/transform.ts

import type { CourseItem } from "../types";

export function sortByName(items: CourseItem[]): CourseItem[] {
  return [...items].sort((a, b) => a.name.localeCompare(b.name));
}
