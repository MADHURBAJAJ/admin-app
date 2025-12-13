// src/modules/courses/types/index.ts

export type CourseItem = {
  id: string;
  name: string;
};

export type LevelFlags = {
  has_groups: boolean;
  has_papers: boolean;
  has_subjects: boolean;
};

export type LevelItem = {
  id: string;
  name: string;
  flags: LevelFlags;
};

export type CourseLevel = "course" | "level" | "group" | "paper" | "subject";

export type CourseSelection = {
  courseId: string | null;
  levelId: string | null;
  groupId: string | null;
  paperId: string | null;
  subjectId: string | null;
  selectedLevelFlags: LevelFlags | null;
};
