import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

// DELETE /api/analytics/batches/delete
// Body: { batchId: string }
export async function DELETE(req: NextRequest) {
  try {
    const { batchId } = await req.json();
    if (!batchId) {
      return NextResponse.json({ success: false, error: 'Missing batchId' }, { status: 400 });
    }
    // Delete questions first to satisfy FK constraints
    const { data: qDel, error: qErr } = await supabase
      .from('analytics_questions')
      .delete()
      .eq('batch_id', batchId)
      .select('id');
    if (qErr) {
      return NextResponse.json({ success: false, error: qErr.message }, { status: 500 });
    }
    // Delete batch row
    const { data: bDel, error: bErr } = await supabase
      .from('analytics_upload_batches')
      .delete()
      .eq('id', batchId)
      .select('id');
    if (bErr) {
      return NextResponse.json({ success: false, error: bErr.message }, { status: 500 });
    }
    return NextResponse.json({ success: true, deleted_questions: Array.isArray(qDel) ? qDel.length : 0, deleted_batches: Array.isArray(bDel) ? bDel.length : 0 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
