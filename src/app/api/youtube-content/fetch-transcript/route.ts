// src/app/api/fetch-transcript/route.ts
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { supabaseServer as supabase } from "@/lib/supabaseServer";
import { YoutubeTranscript } from "youtube-transcript";

type TranscriptItem = { text: string };
type TranscriptStatus = "pending" | "available" | "unavailable" | "error";

/* ============================================================
   Helper: Extract Video ID
============================================================ */
function extractVideoId(url: string): string | null {
  try {
    const u = new URL(url);

    if (u.hostname === "youtu.be") return u.pathname.slice(1);

    const v = u.searchParams.get("v");
    if (v) return v;

    const m =
      url.match(/shorts\/([A-Za-z0-9_-]{11})/) ||
      url.match(/embed\/([A-Za-z0-9_-]{11})/);

    return m?.[1] || null;
  } catch {
    return null;
  }
}

/* ============================================================
   Helper: TimedText (Captions XML)
============================================================ */
function decodeHtmlEntities(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

async function fetchTimedText(videoId: string): Promise<TranscriptItem[]> {
  try {
    const url = `https://video.google.com/timedtext?lang=en&v=${videoId}`;
    const res = await fetch(url);

    console.log("🟣 [TIMEDTEXT] HTTP:", res.status);
    if (!res.ok) return [];

    const xml = await res.text();
    console.log("🟣 [TIMEDTEXT] XML length:", xml.length);

    if (!xml.includes("<text")) return [];

    const items: TranscriptItem[] = [];
    const regex = /<text[^>]*>([\s\S]*?)<\/text>/g;

    let match: RegExpExecArray | null;
    while ((match = regex.exec(xml))) {
      const cleaned = decodeHtmlEntities(match[1]).replace(/\s+/g, " ").trim();
      if (cleaned) items.push({ text: cleaned });
    }

    return items;
  } catch (err) {
    console.warn("🟣 [TIMEDTEXT ERROR]:", err);
    return [];
  }
}

/* ============================================================
   Helper: Call Transcriber Microservice (yt-dlp + Deepgram)
============================================================ */
async function callTranscriberService(
  youtube_url: string
): Promise<string | null> {
  const baseUrl =
    process.env.TRANSCRIBE_SERVICE_URL || "http://localhost:5051";

  const endpoint = `${baseUrl.replace(/\/$/, "")}/transcribe`;

  console.log("🛰 [SERVICE CALL] POST", endpoint);

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ youtube_url }),
    });

    console.log("🛰 [SERVICE CALL] HTTP:", res.status);

    if (!res.ok) {
      const errText = await res.text();
      console.error("🛰 [SERVICE ERROR BODY]:", errText);
      return null;
    }

    const data: any = await res.json();
    if (!data?.success || !data?.transcript) {
      console.error("🛰 [SERVICE ERROR DATA]:", data);
      return null;
    }

    return (data.transcript as string).trim();
  } catch (err) {
    console.error("🛰 [SERVICE EXCEPTION]:", err);
    return null;
  }
}

/* ============================================================
   GET — Sanity Test
============================================================ */
export async function GET() {
  return NextResponse.json({
    ok: true,
    message: "fetch-transcript API is working",
  });
}

/* ============================================================
   POST — Main Handler
============================================================ */
export async function POST(req: Request) {
  let contentId: string | null = null;

  try {
    console.log("🔥 API HIT /api/fetch-transcript");

    const body = await req.json();
    const youtube_url: string = body.youtube_url;
    contentId = body.content_id;

    console.log("➡️ INPUT youtube_url:", youtube_url);
    console.log("➡️ INPUT content_id:", contentId);

    if (!youtube_url || !contentId) {
      return NextResponse.json(
        { success: false, message: "youtube_url & content_id required" },
        { status: 400 }
      );
    }

    const videoId = extractVideoId(youtube_url);
    console.log("🎬 Extracted videoId:", videoId);

    if (!videoId) {
      await supabase
        .from("contents")
        .update({ transcript_status: "error" as TranscriptStatus })
        .eq("id", contentId);

      return NextResponse.json(
        { success: false, message: "Invalid YouTube URL" },
        { status: 400 }
      );
    }

    // mark pending
    await supabase
      .from("contents")
      .update({ transcript_status: "pending" as TranscriptStatus })
      .eq("id", contentId);

    let items: TranscriptItem[] = [];
    let finalText = "";

    /* ========================================================
       STAGE 1 — YoutubeTranscript
    ======================================================== */
    console.log("🔵 [STAGE 1] Trying YoutubeTranscript…");

    try {
      items = (await YoutubeTranscript.fetchTranscript(videoId)) as TranscriptItem[];
      console.log(`🔵 [STAGE 1 DONE] Items: ${items.length}`);
    } catch (err) {
      console.log("🔵 [STAGE 1 FAILED]:", err);
    }

    /* ========================================================
       STAGE 2 — TimedText XML fallback
    ======================================================== */
    if (!items.length) {
      console.log("🟣 [STAGE 2] Trying TimedText XML…");

      items = await fetchTimedText(videoId);
      console.log(`🟣 [STAGE 2 DONE] Items: ${items.length}`);
    }

    if (items.length) {
      finalText = items.map((t) => t.text).join(" ");
    }

    /* ========================================================
       STAGE 3 — Microservice (yt-dlp + Deepgram)
    ======================================================== */
    if (!finalText) {
      console.log("🟠 [STAGE 3] Calling transcriber microservice…");

      const svcText = await callTranscriberService(youtube_url);
      console.log("🟠 [STAGE 3 DONE] svcText length:", svcText?.length);

      if (svcText) {
        finalText = svcText;
      }
    }

    /* ========================================================
       If still empty → unavailable
    ======================================================== */
    if (!finalText) {
      console.log("❌ No transcript from any method");

      await supabase
        .from("contents")
        .update({ transcript_status: "unavailable" as TranscriptStatus })
        .eq("id", contentId);

      return NextResponse.json({
        success: false,
        message:
          "Transcript unavailable (no captions and transcriber service failed).",
      });
    }

    /* ========================================================
       Trim & save
    ======================================================== */
    const MAX = 50000;
    const toStore =
      finalText.length > MAX ? finalText.slice(0, MAX) : finalText;

    console.log("💾 Saving transcript length:", toStore.length);

    const { error: updateErr } = await supabase
      .from("contents")
      .update({
        transcript_text: toStore,
        transcript_status: "available" as TranscriptStatus,
      })
      .eq("id", contentId);

    if (updateErr) throw updateErr;

    console.log("✅ Transcript saved successfully.");

    return NextResponse.json({
      success: true,
      message: "Transcript saved",
      chars: toStore.length,
    });
  } catch (err: any) {
    console.error("❌ INTERNAL ERROR:", err);

    if (contentId) {
      try {
        await supabase
          .from("contents")
          .update({ transcript_status: "error" as TranscriptStatus })
          .eq("id", contentId);
      } catch (innerErr) {
        console.error("❌ Failed to mark status=error:", innerErr);
      }
    }

    return NextResponse.json(
      { success: false, message: "Error: " + (err?.message || "unknown") },
      { status: 500 }
    );
  }
}
