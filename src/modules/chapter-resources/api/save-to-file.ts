import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: Request) {
  try {
    const { content_id } = await req.json();
    console.log("📥 Save-to-file API called:", content_id);

    if (!content_id) {
      return NextResponse.json(
        { error: "Missing content_id" },
        { status: 400 }
      );
    }

    const { data: row, error } = await supabase
      .from("contents")
      .select("extracted_text, transcript_text")
      .eq("id", content_id)
      .single();

    if (error || !row) {
      console.error("❌ Fetch error:", error);
      return NextResponse.json(
        { error: "Content not found" },
        { status: 404 }
      );
    }

    const text =
      row.extracted_text?.trim() ||
      row.transcript_text?.trim() ||
      "";

    if (!text) {
      return NextResponse.json(
        { error: "No extracted_text or transcript_text available" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(text, "utf8");
    const filePath = `raw/${content_id}.txt`;

    const { error: uploadErr } = await supabase.storage
      .from("chapter_contents")
      .upload(filePath, buffer, {
        contentType: "text/plain",
        upsert: true,
      });

    if (uploadErr) {
      console.error("❌ Upload error:", uploadErr);
      return NextResponse.json(
        { error: uploadErr.message },
        { status: 500 }
      );
    }

    await supabase
      .from("contents")
      .update({ extracted_file_path: filePath })
      .eq("id", content_id);

    return NextResponse.json({ success: true, file_path: filePath });
  } catch (err) {
    console.error("💥 API CRASH:", err);
    return NextResponse.json(
      { error: String(err) },
      { status: 500 }
    );
  }
}
