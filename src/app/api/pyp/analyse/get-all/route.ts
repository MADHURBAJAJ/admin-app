import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const paper_id = searchParams.get("paper_id");
  const subject_id = searchParams.get("subject_id");

  let query = supabase.from("pyp_analysis").select("*");

  if (paper_id) query.eq("paper_id", paper_id);
  if (subject_id) query.eq("subject_id", subject_id);

  const { data, error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ data });
}
