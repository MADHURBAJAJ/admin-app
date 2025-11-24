// src/app/api/reindex-content/route.ts
import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const { chapterId, contentIds } = await req.json();

    if (!contentIds || !Array.isArray(contentIds) || contentIds.length === 0) {
      return NextResponse.json(
        { error: "contentIds must be a non-empty array" },
        { status: 400 }
      );
    }

    console.log("🔄 Reindexing contents:", contentIds);

    // 1) DELETE OLD CHUNKS FOR THESE CONTENT IDs
    console.log("🗑️ Removing old chunks…");
    const { error: delErr } = await supabase
      .from("content_chunks")
      .delete()
      .in("content_id", contentIds);

    if (delErr) {
      console.error("❌ Failed deleting old chunks:", delErr);
      return NextResponse.json(
        { error: "Failed deleting chunks", details: delErr.message },
        { status: 500 }
      );
    }

    // 2) FETCH CONTENT DETAILS
    const { data: contents, error: fetchErr } = await supabase
      .from("contents")
      .select(
        "id, chapter_id, title, content_type, resource_type, extracted_text, transcript"
      )
      .in("id", contentIds);

    if (fetchErr) {
      console.error("❌ Failed fetching contents:", fetchErr);
      return NextResponse.json(
        { error: "Failed fetching contents", details: fetchErr.message },
        { status: 500 }
      );
    }

    if (!contents || contents.length === 0) {
      return NextResponse.json(
        { error: "No matching contents found" },
        { status: 404 }
      );
    }

    let indexed = 0;
    let skipped = 0;

    // 3) REINDEX EACH CONTENT
    for (const item of contents) {
      let text: string | null = null;

      if (item.content_type === "pdf") {
        text = item.extracted_text;
      } else if (item.content_type === "youtube") {
        text = item.transcript;
      } else {
        text = item.extracted_text; // teacher notes, documents, etc
      }

      if (!text || text.trim().length < 40) {
        console.log(`⚠️ Skipping ${item.id} — No text`);
        skipped++;
        continue;
      }

      console.log(`📚 Indexing: ${item.title} (${text.length} chars)`);

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_BASE_URL}/api/index-content`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chapterId: item.chapter_id,
            contentId: item.id,
            sourceType: item.resource_type || item.content_type,
            sourceName: item.title,
            text,
          }),
        }
      );

      if (!res.ok) {
        console.error("❌ Index-content failed for:", item.id, await res.text());
        continue;
      }

      indexed++;
    }

    return NextResponse.json({
      success: true,
      indexed,
      skipped,
      totalRequested: contentIds.length,
    });
  } catch (err: any) {
    console.error("💥 Reindex-content error:", err);
    return NextResponse.json(
      { error: "Internal server error", details: err.message },
      { status: 500 }
    );
  }
}
