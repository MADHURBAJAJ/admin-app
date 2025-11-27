export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { OpenAI } from "openai";
import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";

// Supabase client
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

// OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

export async function POST(req: Request) {
  try {
    const { prompt, selectedResources } = await req.json();

    if (!prompt || !selectedResources) {
      return NextResponse.json(
        { error: "Missing prompt or selectedResources" },
        { status: 400 }
      );
    }

    console.log("🟦 /api/ai/run HIT");
    console.log("🧠 Prompt length:", prompt.length);
    console.log("📁 Selected resources:", selectedResources.length);

    // 1️⃣ Upload all files to OpenAI
    const fileIds: string[] = [];

    for (const r of selectedResources) {
      if (!r.file_path) continue;

      console.log("📂 Downloading from Supabase:", r.file_path);

      const { data: stream, error } = await supabase.storage
        .from("chapter_contents")
        .download(r.file_path);

      if (error || !stream) {
        console.error("❌ Supabase download failed:", error);
        continue;
      }

      const arrayBuffer = await stream.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      const tmpPath = path.join("/tmp", `${r.id}.txt`);
      fs.writeFileSync(tmpPath, buffer);

      console.log("📤 Uploading to OpenAI Files API…");

      const uploaded = await openai.files.create({
        file: fs.createReadStream(tmpPath),
        purpose: "assistants",
      });

      console.log("📦 Uploaded:", uploaded.id);
      fileIds.push(uploaded.id);
    }

    // 2️⃣ Create thread — with retry because SDK sometimes returns undefined id
    console.log("🧵 Creating thread…");

    let thread = await openai.beta.threads.create();
    console.log("Thread returned by OpenAI:", thread);

    if (!thread.id) {
      console.warn("⚠️ OpenAI returned thread WITHOUT ID. Retrying…");
      thread = await openai.beta.threads.create();
    }

    if (!thread.id) {
      throw new Error("❌ OpenAI failed to return a valid thread.id");
    }

    // 3️⃣ Add message + file references
    console.log("💬 Adding user message + file attachments…");

    await openai.beta.threads.messages.create(thread.id, {
      role: "user",
      content: prompt,
      attachments: fileIds.map((id) => ({
        file_id: id,
        tools: [{ type: "file_search" }],
      })),
    });

    // 4️⃣ Run assistant
    console.log("🏃 Creating run…");
    console.log("Loaded Assistant ID:", process.env.ASSISTANT_ID);

    const run = await openai.beta.threads.runs.create(thread.id, {
      assistant_id: process.env.ASSISTANT_ID!,
    });

    // 5️⃣ Poll for completion
    console.log("⏳ Polling run status…");

    let updatedRun = run;

    while (updatedRun.status !== "completed") {
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Correct retrieve signature for SDK v6.9.1
      updatedRun = await (openai.beta.threads.runs.retrieve as any)(
        thread.id,
        run.id,
        {}
      );

      console.log("   → Status:", updatedRun.status);
    }

    // 6️⃣ Retrieve messages
    console.log("📨 Fetching final messages…");

    const messages = await openai.beta.threads.messages.list(thread.id);
    const lastMessage = messages.data[0];

    let answer = "";

    for (const block of lastMessage.content) {
      if (block.type === "text") {
        answer += block.text.value;
      }
    }

    console.log("✅ Final answer generated.");

    return NextResponse.json({ result: answer });

  } catch (err: any) {
    console.error("💥 Server Error:", err);
    return NextResponse.json(
      { error: err.message || "Unknown Server Error" },
      { status: 500 }
    );
  }
}
