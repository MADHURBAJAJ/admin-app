import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const pyp_id = searchParams.get("pyp_id");

  if (!pyp_id)
    return NextResponse.json({ success: false, error: "Missing pyp_id" });
  // First try the pyp_papers table (preferred single source of truth)
  const { data: paper, error: paperErr } = await supabase
    .from("pyp_papers")
    .select("id, reconstructed_text, reconstructed_status, reconstructed_log, reconstructed_at")
    .eq("id", pyp_id)
    .single();

  if (paperErr == null && paper && paper.reconstructed_text) {
    // return shape compatible with existing callers (output_content)
    return NextResponse.json({
      success: true,
      data: {
        ...paper,
        output_content: paper.reconstructed_text,
      },
    });
  }

  // Fallback: older AI outputs table
  const { data, error } = await supabase
    .from("pyp_ai_outputs")
    .select("*")
    .eq("pyp_id", pyp_id)
    .eq("output_type", "pyp_reconstruct")
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (error)
    return NextResponse.json({ success: false, error: error.message });

  return NextResponse.json({
    success: true,
    data,
  });
}
