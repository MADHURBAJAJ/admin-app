import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

export async function POST(req: NextRequest) {
  try {
    const supabase = supabaseServer;
    const filters = await req.json();

    const { course_id, level_id, group_id, paper_id, subject_id } = filters;

    // Fetch only IDs + status + storage_path
    const query = supabase
      .from("pyp_papers")
      .select("id, storage_path, extraction_status");

    if (course_id) query.eq("course_id", course_id);
    if (level_id) query.eq("level_id", level_id);
    if (group_id) query.eq("group_id", group_id);
    if (paper_id) query.eq("paper_id", paper_id);
    if (subject_id) query.eq("subject_id", subject_id);

    const { data: papers, error } = await query;

    if (error) throw error;

    // -----------------------------------------------------
    // FILTER UNPROCESSED
    // Extract when:
    //  NULL
    //  "NOT_STARTED"
    //  "FAILED"
    // Also ensure PDF exists (storage_path)
    // -----------------------------------------------------
    const unprocessed = papers.filter((p) => {
      const status = (p.extraction_status || "").toUpperCase();

      return (
        p.storage_path && (
          status === "" ||
          status === "NOT_STARTED" ||
          status === "FAILED" ||
          status === "PENDING"
        )
      );
    });

    // Queue extraction
    for (const p of unprocessed) {
      fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/api/pyp/extract-one`, {
        method: "POST",
        body: JSON.stringify({ paper_id: p.id }),
        headers: { "Content-Type": "application/json" },
      }).catch((e) => console.error("❌ Failed to trigger extract-one:", e));
    }

    return NextResponse.json({
      success: true,
      queued: unprocessed.length,
      skipped: papers.length - unprocessed.length,
    });
  } catch (err: any) {
    console.error("❌ pyp/extract error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
