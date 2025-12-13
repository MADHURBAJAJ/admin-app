export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { OpenAI } from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

export async function POST(req: Request) {
  try {
    const { thread_id, message } = await req.json();

    if (!thread_id || !message) {
      return NextResponse.json(
        { error: "Missing thread_id or message" },
        { status: 400 }
      );
    }

    console.log("\n===============================");
    console.log("💬 CHAT-CONTINUE");
    console.log("Thread:", thread_id);
    console.log("User message:", message);
    console.log("===============================\n");

    // 1️⃣ Add user message to thread
    await openai.beta.threads.messages.create(thread_id, {
      role: "user",
      content: message,
    });

    // 2️⃣ Start a new run
    const run = await openai.beta.threads.runs.create(thread_id, {
      assistant_id: process.env.ASSISTANT_ID!,
    });

    let updatedRun = run;

    while (
      updatedRun.status === "queued" ||
      updatedRun.status === "in_progress"
    ) {
      await new Promise((res) => setTimeout(res, 1500));
      updatedRun = await openai.beta.threads.runs.retrieve(run.id, {
        thread_id,
      });
      console.log("⏳ Chat-run status:", updatedRun.status);
    }

    if (updatedRun.status !== "completed") {
      console.error("❌ Chat run failed:", updatedRun);
      return NextResponse.json(
        { error: "Run failed", details: updatedRun },
        { status: 500 }
      );
    }

    // 3️⃣ Get last assistant message
    const messages = await openai.beta.threads.messages.list(thread_id);
    const last = messages.data?.[0];

    if (!last) {
      return NextResponse.json({
        reply: "⚠️ No reply from AI.",
      });
    }

    let reply = "";
    for (const block of last.content) {
      if (block.type === "text") reply += block.text.value;
    }

    console.log("✅ CHAT REPLY RECEIVED. Length:", reply.length);

    return NextResponse.json({ reply });
  } catch (err: any) {
    console.error("💥 SERVER ERROR in /api/ai/chat-continue");
    console.error(err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
