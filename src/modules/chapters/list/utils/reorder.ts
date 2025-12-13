import { supabase } from "@/lib/supabaseClient";

/* ---------------------------------------------------------
   1. Purely local reorder helper (drag & drop reorder)
--------------------------------------------------------- */
export function moveById<T extends { id: string }>(
  list: T[],
  fromId: string,
  toId: string
): T[] {
  if (fromId === toId) return list;

  const next = [...list];
  const fromIndex = next.findIndex((x) => x.id === fromId);
  const toIndex = next.findIndex((x) => x.id === toId);
  if (fromIndex === -1 || toIndex === -1) return list;

  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);

  return next;
}

/* ---------------------------------------------------------
   2. IsDescendant → prevents indenting under its own child
--------------------------------------------------------- */
export function isDescendant<T extends { id: string; parent_id: string | null }>(
  items: T[],
  sourceId: string,
  targetId: string
): boolean {
  const stack = [sourceId];

  while (stack.length) {
    const current = stack.pop()!;
    const children = items.filter((x) => x.parent_id === current);

    for (const child of children) {
      if (child.id === targetId) return true;
      stack.push(child.id);
    }
  }
  return false;
}

/* ---------------------------------------------------------
   3. Get all descendants of an item (recursive)
--------------------------------------------------------- */
export function getDescendants<T extends { id: string; parent_id: string | null }>(
  items: T[],
  id: string
): string[] {
  const children = items.filter((x) => x.parent_id === id);
  let ids: string[] = [];

  for (const child of children) {
    ids.push(child.id);
    ids = ids.concat(getDescendants(items, child.id));
  }

  return ids;
}

/* ---------------------------------------------------------
   4. Save reorder to DB (calls your RPC)
--------------------------------------------------------- */
export async function saveReorderToDB({
  items,
  subjectId,
  paperId,
}: {
  items: { id: string }[];
  subjectId: string | null;
  paperId: string | null;
}) {
  const targetParent = subjectId || paperId;
  const parentField = subjectId ? "p_subject_id" : "p_paper_id";

  const order = items.map((c) => c.id);

  const { error } = await supabase.rpc("reorder_chapters", {
    [parentField]: targetParent,
    p_order: order,
  });

  if (error) throw error;
}

/* ---------------------------------------------------------
   5. Indent logic — determine new parent + new level
--------------------------------------------------------- */
export function computeIndent<T extends { id: string; level?: number }>(
  items: T[],
  id: string
) {
  const index = items.findIndex((x) => x.id === id);
  if (index <= 0) return null;

  const moved = items[index];
  const prev = items[index - 1];
  if (!prev) return null;

  const newLevel = Math.min((prev.level ?? 0) + 1, 10);

  return { newParentId: prev.id, newLevel };
}

/* ---------------------------------------------------------
   6. Unindent logic — move up one level
--------------------------------------------------------- */
export function computeUnindent<T extends { id: string; level?: number }>(
  items: T[],
  id: string
) {
  const index = items.findIndex((x) => x.id === id);
  if (index === -1) return null;

  const moved = items[index];
  const currentLevel = moved.level ?? 0;
  if (currentLevel <= 0) return null;

  const newLevel = currentLevel - 1;
  let newParentId: string | null = null;

  if (newLevel > 0) {
    for (let i = index - 1; i >= 0; i--) {
      const candidate = items[i];
      if ((candidate.level ?? 0) === newLevel - 1) {
        newParentId = candidate.id;
        break;
      }
    }
  }

  return { newParentId, newLevel };
}

/* ---------------------------------------------------------
   7. Promote orphan nodes after deletion
--------------------------------------------------------- */
export async function promoteOrphans() {
  const { data: allChapters, error: fetchErr } = await supabase
    .from("chapters")
    .select("id, parent_id");

  if (fetchErr || !allChapters) return;

  const validIds = new Set(allChapters.map((c) => c.id));
  const orphanIds = allChapters
    .filter((c) => c.parent_id && !validIds.has(c.parent_id))
    .map((c) => c.id);

  if (orphanIds.length === 0) return;

  await supabase
    .from("chapters")
    .update({ parent_id: null, level: 0 })
    .in("id", orphanIds);
}
