// src/app/api/concept-ai/generate/route.ts
import { NextResponse } from "next/server";
import { buildConceptGPTPrompt } from "@/lib/buildConceptGPTPrompt";
import { generateConceptContentFromGPT } from "@/lib/gptGenerateConceptContent";

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const {
      conceptId,
      chapterId,
      contentType,
      generateAs,
      count,
      difficulty,
      sourceMode,
    } = body;

    if (!conceptId || !chapterId || !contentType || !generateAs) {
      return NextResponse.json(
        { error: "Missing required parameters." },
        { status: 400 }
      );
    }

    if (contentType !== generateAs) {
      return NextResponse.json(
        {
          error:
            "Content type and AI generation type must match. Please align both.",
        },
        { status: 400 }
      );
    }

    const finalCount = Math.max(1, Math.min(Number(count) || 1, 20));

    const prompt = await buildConceptGPTPrompt({
      conceptId,
      chapterId,
      contentType,
      generateAs,
      count: finalCount,
      difficulty: difficulty ?? 2,
      sourceMode: sourceMode ?? "fresh",
    });

    if (!prompt) {
      return NextResponse.json(
        { error: "Failed to build GPT prompt." },
        { status: 500 }
      );
    }

    const result = await generateConceptContentFromGPT(prompt);

    if (!result || !Array.isArray(result.items)) {
      return NextResponse.json(
        { error: "AI did not return a valid items array." },
        { status: 500 }
      );
    }

    return NextResponse.json({ items: result.items });
  } catch (err) {
    console.error("💥 Concept AI generate error:", err);
    return NextResponse.json(
      { error: "Internal server error." },
      { status: 500 }
    );
  }
}
