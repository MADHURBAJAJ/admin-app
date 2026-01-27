import { supabaseServer } from "@/lib/supabaseServer";

// ---------- TYPES ----------
export type HierarchyItem = {
  id: string;
  name: string;
};

export type PypHierarchyResponse = {
  levels: HierarchyItem[];
  groups: HierarchyItem[];
  papers: HierarchyItem[];
  subjects: HierarchyItem[];
};

// ---------- MAIN FUNCTION ----------
export async function getPypHierarchy({
  courseId,
  levelId = null,
  groupId = null,
  paperId = null,
}: {
  courseId: string;
  levelId?: string | null;
  groupId?: string | null;
  paperId?: string | null;
}): Promise<PypHierarchyResponse> {
  const supabase = supabaseServer;

  // ---------------------------------
  // LEVELS
  // ---------------------------------
  const { data: levelRows, error: levelErr } = await supabase
    .from("levels")
    .select("id, level_name, level_order")
    .eq("course_id", courseId)
    .order("level_order", { ascending: true });

    console.log("BACKEND LEVEL ROWS:", levelRows);

  const levels: HierarchyItem[] = (levelRows || []).map((l) => ({
    id: l.id,
    name: l.level_name,
  }));

  // ---------------------------------
  // GROUPS
  // ---------------------------------
  let groups: HierarchyItem[] = [];

  if (levelId) {
    const { data: groupRows } = await supabase
      .from("groups")
      .select("id, group_name")
      .eq("level_id", levelId);

    groups = (groupRows || []).map((g) => ({
      id: g.id,
      name: g.group_name,
    }));
  }

  // ---------------------------------
  // PAPERS
  // ---------------------------------
  let papers: HierarchyItem[] = [];

  if (groupId) {
    const { data: paperRows } = await supabase
      .from("papers")
      .select("id, paper_title")
      .eq("group_id", groupId);

    papers = (paperRows || []).map((p) => ({
      id: p.id,
      name: p.paper_title,
    }));
  } else if (levelId) {
    // Some courses (e.g., CA Foundation) do not use groups and have papers directly under a level.
    const { data: paperRows } = await supabase
      .from("papers")
      .select("id, paper_title")
      .eq("level_id", levelId);

    papers = (paperRows || []).map((p) => ({
      id: p.id,
      name: p.paper_title,
    }));
  }

  // ---------------------------------
  // SUBJECTS
  // ---------------------------------
  let subjects: HierarchyItem[] = [];

  if (paperId) {
    const { data: subjectRows } = await supabase
      .from("subjects")
      .select("id, subject_name")
      .eq("paper_id", paperId);

    subjects = (subjectRows || []).map((s) => ({
      id: s.id,
      name: s.subject_name,
    }));
  }

  return {
    levels,
    groups,
    papers,
    subjects,
  };
}
