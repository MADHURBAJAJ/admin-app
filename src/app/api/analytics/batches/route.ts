import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

// Fetch all batches for a given selection (course/level/group/paper/subject)
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { courseId, levelId, groupId, paperId, subjectId } = body || {};
  let query = supabase.from('analytics_upload_batches').select('*').order('uploaded_at', { ascending: false });
  if (courseId) query = query.eq('course_id', courseId);
  if (levelId) query = query.eq('level_id', levelId);
  if (groupId) query = query.eq('group_id', groupId);
  if (paperId) query = query.eq('paper_id', paperId);
  if (subjectId) query = query.eq('subject_id', subjectId);
    const { data: batches, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
    if (!Array.isArray(batches) || batches.length === 0) {
      return NextResponse.json({ success: true, data: [] });
    }

    // Build summaries from analytics_questions for these batch IDs
    const batchIds = batches.map((b: any) => b.id).filter(Boolean);
    const { data: qrows, error: qerr } = await supabase
      .from('analytics_questions')
      .select('batch_id, paper_type, attempt, chapter_name')
      .in('batch_id', batchIds);
    if (qerr) {
      // Don't fail the whole request; return batches without summary
      return NextResponse.json({ success: true, data: batches });
    }

    // Aggregate per-batch
    const summaryMap = new Map<string, { paper_type?: string; attempts: Set<string>; chapters: Set<string> }>();
    (Array.isArray(qrows) ? qrows : []).forEach((row: any) => {
      const id = row.batch_id;
      if (!id) return;
      if (!summaryMap.has(id)) {
        summaryMap.set(id, { paper_type: undefined, attempts: new Set<string>(), chapters: new Set<string>() });
      }
      const s = summaryMap.get(id)!;
      // Prefer the first non-null paper_type
      if (!s.paper_type && row.paper_type) s.paper_type = String(row.paper_type);
      if (row.attempt) s.attempts.add(String(row.attempt));
      if (row.chapter_name) s.chapters.add(String(row.chapter_name));
    });

    const enriched = batches.map((b: any) => {
      const s = summaryMap.get(b.id);
      return {
        ...b,
        summary: s
          ? {
              paper_type: s.paper_type || null,
              attempts: Array.from(s.attempts).filter(Boolean).sort((a, b) => b.localeCompare(a)),
              chapters: Array.from(s.chapters).filter(Boolean),
            }
          : null,
      };
    });

    return NextResponse.json({ success: true, data: enriched });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
