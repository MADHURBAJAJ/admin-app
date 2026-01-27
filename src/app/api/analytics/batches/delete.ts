import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

// Delete a batch and all its questions
export async function DELETE(req: NextRequest) {
  try {
    const { batchId } = await req.json();
    if (!batchId) {
      return NextResponse.json({ success: false, error: 'Missing batchId' }, { status: 400 });
    }
    // Delete questions first
    const { error: qErr } = await supabase.from('analytics_questions').delete().eq('batch_id', batchId);
    if (qErr) {
      return NextResponse.json({ success: false, error: qErr.message }, { status: 500 });
    }
  // Delete batch (correct table)
  const { error: bErr } = await supabase.from('analytics_upload_batches').delete().eq('id', batchId);
    if (bErr) {
      return NextResponse.json({ success: false, error: bErr.message }, { status: 500 });
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
