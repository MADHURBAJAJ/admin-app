import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { courseId, levelId, groupId, paperId, subjectId } = body || {};
    // Build filter
    let query = supabase.from('analytics_questions').select('*');
    if (courseId) query = query.eq('course_id', courseId);
    if (levelId) query = query.eq('level_id', levelId);
    if (groupId) query = query.eq('group_id', groupId);
    if (paperId) query = query.eq('paper_id', paperId);
    if (subjectId) query = query.eq('subject_id', subjectId);
    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ success: true, data });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
