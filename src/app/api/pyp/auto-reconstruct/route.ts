import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/**
 * AUTO RECONSTRUCT PYP PAPER
 * Triggered automatically after extraction.
 */
export async function POST(req: Request) {
  try {
    const { pyp_id } = await req.json();
    if (!pyp_id) {
      return NextResponse.json(
        { success: false, error: "Missing pyp_id" },
        { status: 400 }
      );
    }

    console.log("🚀 Auto Reconstruction Started for:", pyp_id);

    // 1️⃣ Load PYP row
    const { data: pyp, error: pypErr } = await supabase
      .from("pyp_papers")
      .select("*")
      .eq("id", pyp_id)
      .single();

    if (pypErr || !pyp) {
      return NextResponse.json(
        { success: false, error: "Paper not found" },
        { status: 404 }
      );
    }

    if (!pyp.raw_text || pyp.raw_text.length < 50) {
      await supabase
        .from("pyp_papers")
        .update({
          reconstructed_status: "FAILED",
          reconstructed_log: "OCR output too short for reconstruction",
        })
        .eq("id", pyp_id);

      return NextResponse.json({
        success: false,
        error: "Raw OCR text is empty or too short",
      });
    }

    console.log("📄 Raw OCR text found, length:", pyp.raw_text.length);

    // 2️⃣ Load prompt template for reconstruction
    const { data: template, error: promptErr } = await supabase
      .from("ai_prompt_templates")
      .select("*")
      .eq("purpose_key", "pyp_reconstruct")
      .single();

    if (promptErr || !template) {
      await supabase
        .from("pyp_papers")
        .update({
          reconstructed_status: "FAILED",
          reconstructed_log: "Prompt template missing: pyp_reconstruct",
        })
        .eq("id", pyp_id);

      return NextResponse.json({
        success: false,
        error: "Missing prompt template for pyp_reconstruct",
      });
    }

    console.log("🧠 Loaded reconstruction prompt template");

    // 3️⃣ Build final user prompt by inserting raw OCR text
    const finalPrompt =
      (template.system_prompt || "") +
      "\n\n" +
      template.user_prompt?.replace("{{extracted_text}}", pyp.raw_text);

    console.log("📝 Prompt prepared, sending to AI…");

    // 4️⃣ Build resource object for /api/ai/run
    const selectedResources = [
      {
        id: pyp.id,
        title: pyp.attempt_label || "Question Paper",
        content_type: "pyp_raw",
        extracted_text: pyp.raw_text,
        file_path: null,
        storage_path: null,
        file_url: null,
      },
    ];

    // 5️⃣ Run AI - call your existing AI pipeline
    const aiResponse = await fetch(
      `${process.env.NEXT_PUBLIC_BASE_URL}/api/ai/run`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "pyp_reconstruct",
          prompt: finalPrompt,
          selectedResources,
          chapter_id: "pyp-mode",
          pyp_id: pyp_id,
          saveToDb: true, // ensures save-output writes to pyp_ai_outputs
        }),
      }
    );

    const aiJson = await aiResponse.json();

    if (!aiResponse.ok) {
      console.error("❌ AI reconstruction error:", aiJson);

      await supabase
        .from("pyp_papers")
        .update({
          reconstructed_status: "FAILED",
          reconstructed_log: aiJson.error || "AI reconstruction failed",
        })
        .eq("id", pyp_id);

      return NextResponse.json(
        { success: false, error: aiJson.error },
        { status: 500 }
      );
    }

    console.log("✅ AI reconstruction completed:", aiJson.thread_id);

    // 6️⃣ Mark DONE in pyp table
    await supabase
      .from("pyp_papers")
      .update({
        reconstructed_status: "DONE",
        reconstructed_log: "Reconstruction completed and saved to pyp_ai_outputs",
      })
      .eq("id", pyp_id);

    return NextResponse.json({
      success: true,
      pyp_id,
      thread: aiJson.thread_id,
      message: "Auto reconstruction completed successfully",
    });
  } catch (err: any) {
    console.error("💥 Auto-reconstruct server error:", err);

    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
