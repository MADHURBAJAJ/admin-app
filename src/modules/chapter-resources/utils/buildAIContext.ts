import type { HierarchyObject } from "@/types/hierarchy";

/**
 * Build a clean, human-readable academic context
 * to feed into AI prompts.
 */
export function buildAIContext(h: HierarchyObject | null): string {
  if (!h) return "";

  const parts: string[] = [];

  // Course (e.g., CA, CMA, ACCA)
  if (h.course?.name) parts.push(h.course.name);

  // Level (e.g., Intermediate, Foundation)
  if (h.level?.name) parts.push(h.level.name);

  // Group (optional)
  if (h.group?.name) parts.push(h.group.name);

  // Paper (e.g., Accounting, Law)
  if (h.paper?.name) parts.push(`Paper: ${h.paper.name}`);

  // Subject
  if (h.subject?.name) parts.push(`Subject: ${h.subject.name}`);

  // Chapter
  if (h.chapter?.name) parts.push(`Chapter: ${h.chapter.name}`);

  // Join cleanly
  return parts.join(" → ");
}
