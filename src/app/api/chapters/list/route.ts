export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { paperId, subjectId } = body || {};

    if (!paperId && !subjectId) {
      return NextResponse.json({ success: false, error: 'paperId or subjectId is required' }, { status: 400 });
    }

    // If subjectId provided, return chapters for that subject (strict filter)
    if (subjectId) {
      const { data, error } = await supabase
        .from('chapters')
        .select('id, chapter_name, chapter_number, subject_id, paper_id')
        .eq('subject_id', subjectId)
        .order('chapter_number', { ascending: true });

      if (error) {
        console.error('chapters/list error (subjectId):', error);
        return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
      }

      return NextResponse.json({ success: true, chapters: data || [] });
    }

    // Else, filter chapters strictly by paper_id
    const { data, error } = await supabase
      .from('chapters')
      .select('id, chapter_name, chapter_number, subject_id, paper_id')
      .eq('paper_id', paperId)
      .order('chapter_number', { ascending: true });

    if (error) {
      console.error('chapters/list error (paperId):', error);
      return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
    }

    return NextResponse.json({ success: true, chapters: data || [] });
  } catch (err: any) {
    console.error('chapters/list POST error:', err);
    return NextResponse.json({ success: false, error: err?.message || String(err) }, { status: 500 });
  }
}
