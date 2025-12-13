import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);

    const course_id = url.searchParams.get("course_id");
    const level_id = url.searchParams.get("level_id");
    const group_id = url.searchParams.get("group_id");
    const paper_id = url.searchParams.get("paper_id");
    const subject_id = url.searchParams.get("subject_id");

    let query = supabase
      .from("pyp_papers")
      .select("*")
      .order("created_at", { ascending: false });

    if (course_id) query.eq("course_id", course_id);
    if (level_id) query.eq("level_id", level_id);
    if (group_id) query.eq("group_id", group_id);
    if (paper_id) query.eq("paper_id", paper_id);
    if (subject_id) query.eq("subject_id", subject_id);

    const { data, error } = await query;

    if (error) throw error;

    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    console.error("❌ /api/pyp/list error:", err);
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
