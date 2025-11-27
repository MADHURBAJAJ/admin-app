// /src/app/api/index-content/route.ts
import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";
import { openai } from "@/lib/openai";
import { chunkText } from "@/lib/chunkText";

export const maxDuration = 300; // allow long running ops

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const {
      chapterId,
      contentId,
      sourceType,
      sourceName,
      text,
    }: {
      chapterId: string;
      contentId?: string;
      sourceType: string;
      sourceName?: string;
      text: string;
    } = body;

    if (!chapterId || !sourceType || !text) {
      return NextResponse.json(
        { error: "chapterId, sourceType & text are required" },
        { status: 400 }
      );
    }

    // ---------------------------
    // 1) CHUNK THE TEXT
    // ---------------------------
    const chunks = chunkText(text, {
      maxChars: 1200,
      overlapRatio: 0.10,
    });

    if (!chunks.length) {
      return NextResponse.json(
        { error: "Text produced zero chunks" },
        { status: 400 }
      );
    }

    // ---------------------------
    // 2) CLEAR EXISTING CHUNKS (when reindexing)
    // ---------------------------
    if (contentId) {
      await supabase.from("content_chunks").delete().eq("content_id", contentId);
    }

    const BATCH_SIZE = 40;
    let totalInserted = 0;

    // ---------------------------
    // 3) INSERT CHUNKS + EMBEDDINGS
    // ---------------------------
    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);

      const embeddingRes = await openai.embeddings.create({
        model: "text-embedding-3-small",
        input: batch.map((c) => c.text),
      });

      const rows = batch.map((chunk, idx) => ({
        chapter_id: chapterId,
        content_id: contentId ?? null,
        source_type: sourceType,
        source_name: sourceName ?? null,
        chunk_index: i + idx,
        content_text: chunk.text,
        embedding: embeddingRes.data[idx].embedding,
      }));

      const { error } = await supabase.from("content_chunks").insert(rows);

      if (error) {
        console.error("❌ Supabase chunk insert error:", error);
        throw new Error(error.message);
      }

      totalInserted += rows.length;
    }

    // ---------------------------
    // 4) UPDATE chunk_count IN DB
    // ---------------------------
    if (contentId) {
      await supabase
        .from("contents")
        .update({
          chunk_count: chunks.length,
        })
        .eq("id", contentId);
    }

    return NextResponse.json({
      success: true,
      message: "Content indexed successfully",
      chunks: chunks.length,
      inserted: totalInserted,
    });
  } catch (err: any) {
    console.error("🔥 index-content error:", err);
    return NextResponse.json(
      { error: "Internal server error", details: err.message },
      { status: 500 }
    );
  }
}
