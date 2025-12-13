import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

export async function GET(req: NextRequest) {
  try {
    const supabase = supabaseServer;
    const { searchParams } = new URL(req.url);

    const course_id = searchParams.get("course_id");
    if (!course_id)
      return NextResponse.json({ error: "course_id missing" }, { status: 400 });

    const { data, error } = await supabase
      .from("pyp_mapping")
      .select(
        `
        concept_id,
        concepts (title),
        pyp_papers (attempt_label)
      `
      )
      .order("concept_id");

    if (error) throw error;

    // TODO: Transform into heatmap matrix

    return NextResponse.json({ success: true, raw: data });
  } catch (err: any) {
    return NextResponse.json(
      { error: "Internal error", detail: err.message },
      { status: 500 }
    );
  }
}
