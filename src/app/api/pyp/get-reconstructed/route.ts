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
