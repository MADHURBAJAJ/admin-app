// /src/app/api/reindex-content/route.ts

import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";

export const maxDuration = 300; // long running allowed

export async function POST(req: NextRequest) {
  try {
    const { contentIds } = await req.json();

    console.log("📥 Reindex request:", contentIds);

    if (!Array.isArray(contentIds) || contentIds.length === 0) {
      return NextResponse.json(
        { error: "contentIds[] is required" },
        { status: 400 }
      );
    }

    // 1️⃣ Fetch all content rows
    const { data: contents, error: fetchErr } = await supabase
      .from("contents")
      .select("id, chapter_id, extracted_text, transcript_text, file_url")
      .in("id", contentIds);

    if (fetchErr) {
      console.error("❌ Fetch error:", fetchErr);
      return NextResponse.json(
        { error: "Failed to fetch content objects", details: fetchErr.message },
        { status: 500 }
      );
    }

    if (!contents || contents.length === 0) {
      return NextResponse.json(
        { error: "No content found for these IDs" },
        { status: 404 }
      );
    }

    console.log("📄 Loaded contents:", contents.length);

    let indexed = 0;
    let skipped = 0;

    // 2️⃣ Loop and process each content row
    for (const c of contents) {
      const text =
        c.extracted_text ||
        c.transcript_text ||
        null;

      if (!text) {
        console.warn("⚠️ Skipping content with no text:", c.id);
        skipped++;
        continue;
      }

      console.log(`📤 Reindexing content ${c.id}…`);

      // 3️⃣ Call index-content internally
      const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/api/index-content`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterId: c.chapter_id,
          contentId: c.id,
          sourceType: "content",
          sourceName: `content-${c.id}`,
          text,
        }),
      });

      if (!res.ok) {
        console.error(
          `❌ index-content failed for ${c.id}:`,
          await res.text()
        );
        skipped++;
        continue;
      }

      indexed++;
    }

    console.log("✅ Reindex complete:", { indexed, skipped });

    return NextResponse.json({ indexed, skipped });
  } catch (err: any) {
    console.error("🔥 Fatal error in reindex-content:", err);
    return NextResponse.json(
      { error: err.message || "Unexpected server error" },
      { status: 500 }
    );
  }
}
