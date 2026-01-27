
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

// Helper: normalize attempt from various possible keys or hierarchy
function deriveAttempt(q: any, concept?: any, topic?: any, chapter?: any): string | null {
  // Prefer explicit per-question attempt fields
  const raw = q?.attempt ?? q?.attempt_label ?? q?.exam_attempt ?? q?.examAttempt ?? null;
  let attempt = raw ? String(raw).trim() : null;
  // If not present on question, look upwards
  if (!attempt) attempt = concept?.attempt ? String(concept.attempt).trim() : null;
  if (!attempt) attempt = topic?.attempt ? String(topic.attempt).trim() : null;
  if (!attempt) attempt = chapter?.attempt ? String(chapter.attempt).trim() : null;
  // Compose from month/year if available
  const month = q?.month ?? concept?.month ?? topic?.month ?? chapter?.month;
  const year = q?.year ?? concept?.year ?? topic?.year ?? chapter?.year;
  if (!attempt && month && year) {
    attempt = `${String(month).trim()} ${String(year).trim()}`;
  }
  return attempt || null;
}

// Helper: normalize marks to a number
function deriveMarks(q: any): number | null {
  const m = q?.marks ?? q?.mark ?? q?.score ?? null;
  if (typeof m === 'number') return isNaN(m) ? 0 : m;
  if (typeof m === 'string') {
    const n = parseFloat(m);
    return isNaN(n) ? 0 : n;
  }
  return 0;
}

// Helper to flatten analytics JSON into question rows (supports subtopics)
function flattenQuestions(data: any[], paperType?: string, selection?: any): any[] {
  const rows: any[] = [];
  (Array.isArray(data) ? data : []).forEach((chapter: any) => {
    const topics = Array.isArray(chapter?.topics) ? chapter.topics : [];
    topics.forEach((topic: any, topicIndex: number) => {
      // New format: topics -> subtopics -> concepts -> questions
      const subtopics = Array.isArray(topic?.subtopics) ? topic.subtopics : null;
      if (Array.isArray(subtopics) && subtopics.length > 0) {
        subtopics.forEach((subtopic: any) => {
          const concepts = Array.isArray(subtopic?.concepts) ? subtopic.concepts : [];
          concepts.forEach((concept: any) => {
            const questions = Array.isArray(concept?.questions) ? concept.questions : [];
            questions.forEach((q: any) => {
              const attempt = deriveAttempt(q, concept, topic, chapter);
              const marks = deriveMarks(q);
              rows.push({
                chapter_no: chapter.chapter_no,
                chapter_name: chapter.chapter_name,
                // topic_no may not be present in new JSON; fallback to index
                topic_no: typeof topic?.topic_no === 'number' && !isNaN(topic.topic_no) ? topic.topic_no : topicIndex,
                topic_name: topic.topic_name,
                subtopic_name: subtopic?.subtopic_name ?? null,
                concept_name: concept.concept_name,
                question_no: q.question_no,
                // Prefer explicit question_text; fallback to prompt
                question_text: q.question_text ?? q.prompt ?? null,
                // Store optional richer fields if provided
                prompt: q.prompt ?? null,
                full_question_text: q.full_question_text ?? null,
                attempt,
                marks,
                paper_type: paperType || null,
                course_id: selection?.courseId || null,
                level_id: selection?.levelId || null,
                group_id: selection?.groupId || null,
                paper_id: selection?.paperId || null,
                subject_id: selection?.subjectId || null,
              });
            });
          });
        });
      } else {
        // Backward compatibility: old format had concepts directly under topic
        const concepts = Array.isArray(topic?.concepts) ? topic.concepts : [];
        concepts.forEach((concept: any) => {
          const questions = Array.isArray(concept?.questions) ? concept.questions : [];
          questions.forEach((q: any) => {
            const attempt = deriveAttempt(q, concept, topic, chapter);
            const marks = deriveMarks(q);
            rows.push({
              chapter_no: chapter.chapter_no,
              chapter_name: chapter.chapter_name,
              topic_no: typeof topic?.topic_no === 'number' && !isNaN(topic.topic_no) ? topic.topic_no : topicIndex,
              topic_name: topic.topic_name,
              subtopic_name: null,
              concept_name: concept.concept_name,
              question_no: q.question_no,
              question_text: q.question_text ?? q.prompt ?? null,
              prompt: q.prompt ?? null,
              full_question_text: q.full_question_text ?? null,
              attempt,
              marks,
              paper_type: paperType || null,
              course_id: selection?.courseId || null,
              level_id: selection?.levelId || null,
              group_id: selection?.groupId || null,
              paper_id: selection?.paperId || null,
              subject_id: selection?.SubjectId || selection?.subjectId || null,
            });
          });
        });
      }
    });
  });
  return rows;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    console.log('Received body:', JSON.stringify(body));
    // Support both old (array) and new ({ chapters, selection, paperType }) formats
    const chapters = Array.isArray(body) ? body : body.chapters;
    const paperType = Array.isArray(body) ? null : body.paperType;
    const selection = Array.isArray(body) ? null : body.selection;
    console.log('Parsed chapters:', Array.isArray(chapters), 'Count:', chapters?.length);
    if (!Array.isArray(chapters)) {
      console.error('Invalid chapters data:', chapters);
      return NextResponse.json({ success: false, error: 'Invalid chapters data.' }, { status: 400 });
    }
    const questions = flattenQuestions(chapters, paperType, selection);
    console.log('Flattened questions:', questions.length);
    if (!questions.length) {
      console.error('No questions found in data.');
      return NextResponse.json({ success: false, error: 'No questions found in data.' }, { status: 400 });
    }

    // Use a single SQL transaction for batch and questions
    const batchId = uuidv4();
    const batchInsert = {
      id: batchId,
      course_id: selection?.courseId || null,
      level_id: selection?.levelId || null,
      group_id: selection?.groupId || null,
      paper_id: selection?.paperId || null,
      subject_id: selection?.subjectId || null,
      upload_type: paperType || null, // e.g. 'pyp', 'mtp', etc.
      notes: null, // or any notes you want to add
      paper_type: paperType || null, // for UI display
      raw_json: chapters // for UI display
    };
    const questionsWithBatch = questions.map((q) => ({
      ...q,
      batch_id: batchId
    }));
    console.log('Batch insert object:', batchInsert);
    console.log('First question with batch:', questionsWithBatch[0]);
    console.log('Total questions to insert:', questionsWithBatch.length);

    // Use Supabase SQL RPC for transaction
    const { error: txError } = await supabase.rpc('insert_analytics_batch_and_questions', {
      batch: batchInsert, // pass as plain object
      questions: questionsWithBatch, // pass as plain array
    });
    if (txError) {
      console.error('RPC error:', txError.message);
      return NextResponse.json({ success: false, error: txError.message }, { status: 500 });
    }
    console.log('RPC success: batch and questions inserted');
    return NextResponse.json({ success: true, inserted: questions.length, batch_id: batchId });
  } catch (err: any) {
    console.error('API error:', err.message, err);
    return NextResponse.json({ success: false, error: err.message }, { status: 400 });
  }
}
