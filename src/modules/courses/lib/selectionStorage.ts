// src/modules/courses/lib/selectionStorage.ts

import type { CourseSelection } from "../types";

const STORAGE_KEY = "courseStructureSelection";

export function saveSelectionToStorage(selection: CourseSelection) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
  } catch (err) {
    console.error("[CourseSelection] Failed to save selection", err);
  }
}

// Reserved for future use if you want to restore on refresh
export function loadSelectionFromStorage(): CourseSelection | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CourseSelection;
  } catch (err) {
    console.error("[CourseSelection] Failed to load selection", err);
    return null;
  }
}
