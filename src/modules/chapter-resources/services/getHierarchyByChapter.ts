import { supabase } from "@/lib/supabaseClient";

export async function getHierarchyByChapter(chapterId: string) {
  if (!chapterId) return null;

  try {
    /* ------------------------------------------------
       1️⃣ CHAPTER
    ------------------------------------------------ */
    const { data: chapter, error: chErr } = await supabase
      .from("chapters")
      .select("id, chapter_name, subject_id, paper_id")
      .eq("id", chapterId)
      .maybeSingle();

    if (chErr) {
      console.error("❌ CHAPTER lookup failed:", chErr);
      return null;
    }
    if (!chapter) {
      console.warn("⚠️ Chapter not found:", chapterId);
      return null;
    }

    /* Initialize structure */
    let subject: any = null;
    let paper: any = null;
    let group: any = null;
    let level: any = null;
    let course: any = null;

    /* ------------------------------------------------
       2️⃣ SUBJECT (if present)
    ------------------------------------------------ */
    if (chapter.subject_id) {
      const { data: subj, error: sErr } = await supabase
        .from("subjects")
        .select("id, subject_name, paper_id, level_id")
        .eq("id", chapter.subject_id)
        .maybeSingle();

      if (sErr) console.error("❌ SUBJECT lookup failed:", sErr);
      else if (subj) subject = subj;
    }

    /* ------------------------------------------------
       3️⃣ PAPER (from subject OR chapter directly)
    ------------------------------------------------ */
    const paperId = subject?.paper_id || chapter.paper_id;

    if (paperId) {
      const { data: p, error: pErr } = await supabase
        .from("papers")
        .select("id, paper_title, level_id, group_id")
        .eq("id", paperId)
        .maybeSingle();

      if (pErr) console.error("❌ PAPER lookup failed:", pErr);
      else if (p) paper = p;
    }

    /* ------------------------------------------------
       4️⃣ GROUP (if paper has group_id)
    ------------------------------------------------ */
    if (paper?.group_id) {
      const { data: g, error: gErr } = await supabase
        .from("groups")
        .select("id, group_name, level_id")
        .eq("id", paper.group_id)
        .maybeSingle();

      if (gErr) console.error("❌ GROUP lookup failed:", gErr);
      else if (g) group = g;
    }

    /* ------------------------------------------------
       5️⃣ LEVEL (priority: subject → paper → group)
    ------------------------------------------------ */
    let levelId: string | null = null;

    if (subject?.level_id) levelId = subject.level_id;
    else if (paper?.level_id) levelId = paper.level_id;
    else if (group?.level_id) levelId = group.level_id;

    if (levelId) {
      const { data: l, error: lErr } = await supabase
        .from("levels")
        .select("id, level_name, course_id")
        .eq("id", levelId)
        .maybeSingle();

      if (lErr) console.error("❌ LEVEL lookup failed:", lErr);
      else if (l) level = l;
    }

    /* ------------------------------------------------
       6️⃣ COURSE (from level.course_id)
    ------------------------------------------------ */
    if (level?.course_id) {
      const { data: c, error: cErr } = await supabase
        .from("courses")
        .select("id, course_name")
        .eq("id", level.course_id)
        .maybeSingle();

      if (cErr) console.error("❌ COURSE lookup failed:", cErr);
      else if (c) course = c;
    }

    /* ------------------------------------------------
       7️⃣ Clean normalized output
    ------------------------------------------------ */
    return {
      chapter: chapter
        ? { id: chapter.id, name: chapter.chapter_name }
        : null,

      subject: subject
        ? { id: subject.id, name: subject.subject_name }
        : null,

      paper: paper
        ? { id: paper.id, name: paper.paper_title }
        : null,

      group: group
        ? { id: group.id, name: group.group_name }
        : null,

      level: level
        ? { id: level.id, name: level.level_name }
        : null,

      course: course
        ? { id: course.id, name: course.course_name }
        : null,
    };
  } catch (err) {
    console.error("💥 Unexpected hierarchy error:", err);
    return null;
  }
}
