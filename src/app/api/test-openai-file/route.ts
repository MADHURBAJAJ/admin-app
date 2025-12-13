import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { OpenAI } from "openai";
import fs from "fs";
import path from "path";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

export async function POST(req: Request) {
  try {
    const { file_path } = await req.json();

    if (!file_path)
      return NextResponse.json({ error: "Missing file_path" }, { status: 400 });

    console.log("🟦 Testing upload for:", file_path);

    // FIXED: Use supabase.storage.from
    const { data: stream, error } = await supabase.storage
      .from("chapter_contents")
      .download(file_path);

    if (error || !stream)
      return NextResponse.json(
        { error: "Supabase download failed", detail: error },
        { status: 500 }
      );

    const tmpPath = path.join("/tmp", "test-file.txt");
    const buffer = Buffer.from(await stream.arrayBuffer());
    fs.writeFileSync(tmpPath, buffer);

    console.log("📤 Uploading to OpenAI...");

    const uploaded = await openai.files.create({
      file: fs.createReadStream(tmpPath),
      purpose: "assistants",
    });

    return NextResponse.json({
      ok: true,
      uploaded_file_id: uploaded.id,
      filename: file_path,
    });

  } catch (err: any) {
    console.error("💥 Error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
