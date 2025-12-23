export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { OpenAI } from "openai";
import { createClient } from "@supabase/supabase-js";

// ----------------------------------------------------------
// 🔧 ENV + CLIENTS
// ----------------------------------------------------------
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

// ----------------------------------------------------------
// 🧠 AUTO RECONSTRUCT PYP PAPER
// ----------------------------------------------------------
export async function POST(req: Request) {
  try {
    const { pyp_id } = await req.json();

    if (!pyp_id) {
      return NextResponse.json(
        { success: false, error: "Missing pyp_id" },
        { status: 400 }
      );
    }

    console.log("🚀 Auto Reconstruction Started:", pyp_id);

    // ------------------------------------------------------
    // 1️⃣ Load PYP paper
    // ------------------------------------------------------
    const { data: pyp, error: pypErr } = await supabase
      .from("pyp_papers")
      .select("id, raw_text, attempt_label")
      .eq("id", pyp_id)
      .single();

    if (pypErr || !pyp) {
      return NextResponse.json(
        { success: false, error: "PYP paper not found" },
        { status: 404 }
      );
    }

    if (!pyp.raw_text || pyp.raw_text.length < 50) {
      await supabase
        .from("pyp_papers")
        .update({
          reconstructed_status: "FAILED",
          reconstructed_log: "OCR text too short for reconstruction",
        })
        .eq("id", pyp_id);

      return NextResponse.json({
        success: false,
        error: "OCR text empty or too short",
      });
    }

    console.log("📄 OCR length:", pyp.raw_text.length);

    // ------------------------------------------------------
    // 2️⃣ Load AI prompt template
    // ------------------------------------------------------
    const { data: template, error: tplErr } = await supabase
      .from("ai_prompt_templates")
      .select("system_prompt, user_prompt")
      .eq("purpose_key", "pyp_reconstruct")
      .single();

    if (tplErr || !template) {
      await supabase
        .from("pyp_papers")
        .update({
          reconstructed_status: "FAILED",
          reconstructed_log: "Missing AI prompt template: pyp_reconstruct",
        })
        .eq("id", pyp_id);

      return NextResponse.json(
        { success: false, error: "Prompt template missing" },
        { status: 500 }
      );
    }

    // ------------------------------------------------------
    // 3️⃣ Build final prompt
    // ------------------------------------------------------
    const finalPrompt =
      (template.system_prompt || "") +
      "\n\n" +
      template.user_prompt.replace("{{extracted_text}}", pyp.raw_text);

    console.log("🧠 Prompt prepared, calling OpenAI…");

    // ------------------------------------------------------
    // 4️⃣ Call OpenAI (direct, simple)
    // ------------------------------------------------------
    const aiResponse = await openai.responses.create({
      model: "gpt-4.1",
      input: finalPrompt,
    });

    const reconstructedText = aiResponse.output_text ?? "";


    if (!reconstructedText || reconstructedText.length < 50) {
      throw new Error("AI returned empty or invalid reconstruction");
    }

    console.log("✅ AI reconstruction received. Length:", reconstructedText.length);

    // ------------------------------------------------------
    // 5️⃣ Save reconstructed output
    // ------------------------------------------------------
    const { error: saveErr } = await supabase
      .from("pyp_papers")
      .update({
        reconstructed_text: reconstructedText,
        reconstructed_status: "DONE",
        reconstructed_log: "Auto reconstruction completed successfully",
        reconstructed_at: new Date().toISOString(),
      })
      .eq("id", pyp_id);

    if (saveErr) {
      console.error("❌ Failed to save reconstruction:", saveErr);
      throw new Error("Failed to save reconstructed output");
    }

    // ------------------------------------------------------
    // 6️⃣ Mark PYP as DONE
    // ------------------------------------------------------
    await supabase
      .from("pyp_papers")
      .update({
        reconstructed_status: "DONE",
        reconstructed_log: "Auto reconstruction completed successfully",
      })
      .eq("id", pyp_id);

    console.log("🎉 Auto reconstruction DONE:", pyp_id);

    // ------------------------------------------------------
    // 7️⃣ Return response
    // ------------------------------------------------------
    return NextResponse.json({
      success: true,
      pyp_id,
      length: reconstructedText.length,
    });
  } catch (err: any) {
    console.error("💥 AUTO-RECONSTRUCT ERROR:", err);

    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
