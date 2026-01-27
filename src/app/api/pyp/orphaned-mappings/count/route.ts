import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";

export async function GET() {
  // Count mappings marked as orphaned
  const { count, error } = await supabase
    .from("pyp_question_mappings")
    .select("id", { count: "exact", head: true })
    .eq("orphaned", true);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ count: count || 0 });
}
