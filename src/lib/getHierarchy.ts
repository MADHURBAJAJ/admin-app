import { supabase } from "@/lib/supabaseClient";

export async function getHierarchyByChapter(chapterId: string) {
  if (!chapterId) return null;

  try {
    /* ---------------- 1️⃣ CHAPTER ---------------- */
    const { data: chapter, error: chErr } = await supabase
      .from("chapters")
      .select("id, chapter_name, subject_id")
      .eq("id", chapterId)
      .maybeSingle();   // 🔥 safer

    if (chErr) {
      console.error("❌ CHAPTER lookup failed:", chErr);
      return null;
    }
    if (!chapter) {
      console.warn("⚠️ Chapter not found:", chapterId);
      return null;
    }

    /* ---------------- 2️⃣ SUBJECT ---------------- */
    if (!chapter.subject_id) {
      console.warn("⚠️ Chapter has no subject_id:", chapter);
      return {
        chapter: { id: chapter.id, name: chapter.chapter_name },
        subject: null,
        paper: null,
        group: null,
        level: null,
        course: null,
      };
    }

    const { data: subject, error: sErr } = await supabase
      .from("subjects")
      .select("id, subject_name, paper_id")
      .eq("id", chapter.subject_id)
      .maybeSingle();   // 🔥 safer

    if (sErr) {
      console.error("❌ SUBJECT lookup failed:", sErr);
      return null;
    }

    /* ---------------- 3️⃣ PAPER ---------------- */
    let paper = null;

    if (subject?.paper_id) {
      const { data, error } = await supabase
        .from("papers")
        .select("id, paper_title, group_id, level_id")
        .eq("id", subject.paper_id)
        .maybeSingle();

      if (error) {
        console.error("❌ PAPER lookup failed:", error);
      } else {
        paper = data;
      }
    }

    /* ---------------- 4️⃣ GROUP ---------------- */
    let group = null;
    let level = null;

    if (paper?.group_id) {
      const { data: grp, error } = await supabase
        .from("groups")
        .select("id, group_name, level_id")
        .eq("id", paper.group_id)
        .maybeSingle();

      if (error) {
        console.error("❌ GROUP lookup failed:", error);
      } else if (grp) {
        group = { id: grp.id, name: grp.group_name };

        // Level via group
        if (grp.level_id) {
          const { data: lvl, error: lvlErr } = await supabase
            .from("levels")
            .select("id, level_name, course_id")
            .eq("id", grp.level_id)
            .maybeSingle();

          if (lvlErr) {
            console.error("❌ LEVEL (via group) lookup failed:", lvlErr);
          } else if (lvl) {
            level = {
              id: lvl.id,
              name: lvl.level_name,
              course_id: lvl.course_id,
            };
          }
        }
      }
    }

    /* ---------------- 5️⃣ LEVEL directly from PAPER ---------------- */
    if (!level && paper?.level_id) {
      const { data: lvl, error } = await supabase
        .from("levels")
        .select("id, level_name, course_id")
        .eq("id", paper.level_id)
        .maybeSingle();

      if (error) {
        console.error("❌ LEVEL (via paper) lookup failed:", error);
      } else if (lvl) {
        level = {
          id: lvl.id,
          name: lvl.level_name,
          course_id: lvl.course_id,
        };
      }
    }

    /* ---------------- 6️⃣ COURSE ---------------- */
    let course = null;

    if (level?.course_id) {
      const { data, error } = await supabase
        .from("courses")
        .select("id, course_name")
        .eq("id", level.course_id)
        .maybeSingle();

      if (error) {
        console.error("❌ COURSE lookup failed:", error);
      } else if (data) {
        course = { id: data.id, name: data.course_name };
      }
    }

    /* ---------------- 7️⃣ RETURN CLEAN HIERARCHY ---------------- */
    return {
      chapter: {
        id: chapter.id,
        name: chapter.chapter_name,
      },
      subject: subject
        ? { id: subject.id, name: subject.subject_name }
        : null,
      paper: paper
        ? { id: paper.id, name: paper.paper_title }
        : null,
      group: group,
      level: level,
      course: course,
    };
  } catch (err) {
    console.error("💥 Unexpected hierarchy error:", err);
    return null;
  }
}
