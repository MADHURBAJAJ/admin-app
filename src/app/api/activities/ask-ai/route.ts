import { NextResponse } from "next/server";
import { openai } from "@/lib/openai";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const question = String(body?.question || "").trim();
    if (!question) {
      return NextResponse.json({ error: "A clarification question is required." }, { status: 400 });
    }

    const course = String(body?.course || "the selected curriculum").slice(0, 100);
    const level = String(body?.level || "the selected level").slice(0, 100);
    const subject = String(body?.subject || "the selected subject").slice(0, 100);
    const activityTitle = String(body?.activityTitle || "").slice(0, 300);
    const activityPrompt = String(body?.activityPrompt || "").slice(0, 1500);
    const explanation = String(body?.explanation || "").slice(0, 2500);

    const response = await openai.responses.create({
      model: "gpt-4.1-mini",
      input: [
        {
          role: "system",
          content: `You are a patient ${course} ${level} ${subject} tutor. Answer only the student's clarification about the current activity. Use age-appropriate language, short steps, and a small example or visual text model when helpful. Do not introduce CA or ICAI context. Do not reveal unrelated answers.`,
        },
        {
          role: "user",
          content: `Activity: ${activityTitle}\nQuestion on slide: ${activityPrompt}\nTeacher explanation: ${explanation}\n\nStudent asks: ${question}`,
        },
      ],
      temperature: 0.35,
      max_output_tokens: 500,
    });

    return NextResponse.json({ answer: response.output_text?.trim() || "No clarification was generated." });
  } catch (error) {
    console.error("activity ask-ai error:", error);
    return NextResponse.json({ error: "Could not generate clarification." }, { status: 500 });
  }
}
