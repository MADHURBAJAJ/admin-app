// /src/app/api/reindex-content/route.ts
import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  try {
    const { contentIds } = await req.json();

    console.log("📥 /api/reindex-content body:", { contentIds });

    if (!Array.isArray(contentIds) || contentIds.length === 0) {
      return NextResponse.json(
        { error: "contentIds[] is required" },
        { status: 400 }
      );
    }

    // ---------------------------
    // 1) Fetch content rows
    // ---------------------------
    const { data: contents, error: fetchErr } = await supabase
      .from("contents")
      .select("id, chapter_id, extracted_text, transcript_text")
      .in("id", contentIds);

    if (fetchErr) {
      console.error("❌ Fetch error:", fetchErr);
      return NextResponse.json(
        {
          error: "Failed fetching contents",
          details: fetchErr.message,
        },
        { status: 500 }
      );
    }

    if (!contents || contents.length === 0) {
      return NextResponse.json(
        { error: "No content found for these IDs" },
        { status: 404 }
      );
    }

    console.log("📄 Contents loaded for reindex:", contents.length);

    let indexed = 0;
    let skipped = 0;

    // ---------------------------
    // 2) Loop through each content
    // ---------------------------
    for (const c of contents) {
      const text =
        c.extracted_text ||
        c.transcript_text ||
        null;

      if (!text) {
        console.warn("⚠️ Skipping — no extracted_text/transcript:", c.id);
        skipped++;
        continue;
      }

      console.log(
        `📤 Reindexing content ${c.id} for chapter ${c.chapter_id}…`
      );

      // ---------------------------
      // 3) Call index-content internally
      // ---------------------------
      // 3️⃣ Call index-content internally (auto-detect base URL)
const internalUrl = `${req.nextUrl.origin}/api/index-content`;

const res = await fetch(internalUrl, {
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


      const resJson = await res.json();

      if (!res.ok) {
        console.error("❌ index-content failed:", resJson);
        skipped++;
        continue;
      }

      // ---------------------------
      // 4) Update chunk_count
      // ---------------------------
      await supabase
        .from("contents")
        .update({
          chunk_count: resJson.chunks ?? 0,
        })
        .eq("id", c.id);

      console.log("✅ Successfully reindexed content", c.id);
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
