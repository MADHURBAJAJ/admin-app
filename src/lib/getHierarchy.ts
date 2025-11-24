import { supabase } from "@/lib/supabaseClient";

export async function getHierarchyByChapter(chapterId: string) {
  if (!chapterId) return null;

  try {
    /* ---------------- 1️⃣ CHAPTER ---------------- */
    const { data: chapter, error: chErr } = await supabase
      .from("chapters")
      .select("id, chapter_name, subject_id")
      .eq("id", chapterId)
      .single();

    if (chErr) throw chErr;

    /* ---------------- 2️⃣ SUBJECT ---------------- */
    const { data: subject, error: sErr } = await supabase
      .from("subjects")
      .select("id, subject_name, paper_id")
      .eq("id", chapter.subject_id)
      .single();

    if (sErr) throw sErr;

    /* ---------------- 3️⃣ PAPER ---------------- */
    const { data: paper, error: pErr } = await supabase
      .from("papers")
      .select("id, paper_title, group_id, level_id")
      .eq("id", subject.paper_id)
      .maybeSingle();

    if (pErr) throw pErr;

    let group = null;
    let level = null;

    /* ---------------- 4️⃣ GROUP (if applicable) ---------------- */
    if (paper?.group_id) {
      const { data, error } = await supabase
        .from("groups")
        .select("id, group_name, level_id")
        .eq("id", paper.group_id)
        .maybeSingle();

      if (error) throw error;

      group = data
        ? {
            id: data.id,
            name: data.group_name,
          }
        : null;

      // Now fetch level from group's level_id
      if (data?.level_id) {
        const { data: lvl, error: lvlErr } = await supabase
          .from("levels")
          .select("id, level_name, course_id")
          .eq("id", data.level_id)
          .maybeSingle();

        if (lvlErr) throw lvlErr;

        level = lvl
          ? {
              id: lvl.id,
              name: lvl.level_name,
              course_id: lvl.course_id,
            }
          : null;
      }
    }

    /* ---------------- 5️⃣ LEVEL direct from paper ---------------- */
    if (!level && paper?.level_id) {
      const { data: lvl, error } = await supabase
        .from("levels")
        .select("id, level_name, course_id")
        .eq("id", paper.level_id)
        .maybeSingle();

      if (error) throw error;

      level = lvl
        ? {
            id: lvl.id,
            name: lvl.level_name,
            course_id: lvl.course_id,
          }
        : null;
    }

    /* ---------------- 6️⃣ COURSE from level ---------------- */
    let course = null;

    if (level?.course_id) {
      const { data, error } = await supabase
        .from("courses")
        .select("id, course_name")
        .eq("id", level.course_id)
        .maybeSingle();

      if (error) throw error;

      course = data
        ? {
            id: data.id,
            name: data.course_name,
          }
        : null;
    }

    /* ---------------- 7️⃣ RETURN CLEAN HIERARCHY ---------------- */
    return {
      chapter: {
        id: chapter.id,
        name: chapter.chapter_name,
      },
      subject: {
        id: subject.id,
        name: subject.subject_name,
      },
      paper: paper
        ? {
            id: paper.id,
            name: paper.paper_title,
          }
        : null,
      group: group,
      level: level,
      course: course,
    };
  } catch (err) {
    console.error("❌ Hierarchy fetch failed:", err);
    return null;
  }
}
