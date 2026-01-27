// This endpoint is deprecated and no longer used. See remap-old-mappings-exam-topic-index/route.ts for the current implementation.
export async function POST() {
  return new Response(JSON.stringify({ error: 'Deprecated. Use /api/pyp/remap-old-mappings-exam-topic-index instead.' }), { status: 410 });
}
