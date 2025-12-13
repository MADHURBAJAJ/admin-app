// src/modules/courses/lib/hierarchyUtils.ts

import type { CourseSelection, CourseLevel } from "../types";

export function clearBelowLevel(
  selection: CourseSelection,
  level: CourseLevel
): CourseSelection {
  const base: CourseSelection = { ...selection };

  if (level === "course") {
    base.levelId = null;
    base.groupId = null;
    base.paperId = null;
    base.subjectId = null;
    base.selectedLevelFlags = null;
  } else if (level === "level") {
    base.groupId = null;
    base.paperId = null;
    base.subjectId = null;
  } else if (level === "group") {
    base.paperId = null;
    base.subjectId = null;
  } else if (level === "paper") {
    base.subjectId = null;
  }
  // if level === "subject" → nothing below

  return base;
}

export type BreadcrumbSegment = {
  level: CourseLevel;
  id: string;
  label: string;
};
