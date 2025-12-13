import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/* ----------------------------------------
   Helper: Extract JSON inside markdown
-----------------------------------------*/
function extractJsonBlock(markdown: string): any | null {
  try {
    const match =
      markdown.match(/```json([\s\S]*?)```/i) ||
      markdown.match(/```([\s\S]*?)```/);

    if (!match) return null;

    const cleaned = match[1].trim();

    try {
      return JSON.parse(cleaned);
    } catch {
      return null;
    }
  } catch {
    return null;
  }
}

export async function POST(req: Request) {
  try {
    const {
      chapter_id,
      purpose,
      output,
      selectedResources,
      pyp_id, // 🔹 optional PYP id
    } = await req.json();

    if (!purpose || !output) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing purpose or output.",
          details: { purpose, outputExists: !!output },
        },
        { status: 400 }
      );
    }

    /* ----------------------------------------
       JSON extraction (only for non-PYP)
    -----------------------------------------*/
    let jsonContent: any = null;

    if (!purpose.startsWith("pyp_")) {
      // 🔹 Only chapters get auto JSON detection
      try {
        jsonContent = JSON.parse(output);
      } catch {
        jsonContent = null;
      }

      if (!jsonContent) {
        const extracted = extractJsonBlock(output);
        if (extracted) jsonContent = extracted;
      }
    }

    console.log("📦 SAVE AI OUTPUT");
    console.log("   → chapter_id:", chapter_id);
    console.log("   → pyp_id:", pyp_id);
    console.log("   → purpose:", purpose);
    console.log("   → json extracted:", !!jsonContent && !purpose.startsWith("pyp_"));
    console.log("   → resources:", selectedResources?.length || 0);

    /* ----------------------------------------
       🟧 PYP OUTPUTS — TEXT ONLY (NO JSON)
    -----------------------------------------*/
    if (purpose.startsWith("pyp_")) {
      if (!pyp_id) {
        return NextResponse.json(
          {
            success: false,
            error: "Missing pyp_id for PYP AI output.",
          },
          { status: 400 }
        );
      }

      const { error } = await supabase.from("pyp_ai_outputs").insert({
        pyp_id,
        output_type: purpose,
        output_content: output, // full markdown / text
        output_json: null,       // ❌ JSON DISABLED FOR PYP
        source_resources: selectedResources || [],
        model_used: "gpt-5.1",
      });

      if (error) {
        console.error("❌ Supabase insert error (PYP):", error);
        return NextResponse.json(
          { success: false, error: error.message },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        table: "pyp_ai_outputs",
        message: "PYP AI output saved successfully (TEXT ONLY).",
        jsonDetected: false,
      });
    }

    /* ----------------------------------------
       🟦 NON-PYP: chapter outputs (with JSON logic)
    -----------------------------------------*/
    if (!chapter_id) {
      return NextResponse.json(
        {
          success: false,
          error:
            "Missing chapter_id for non-PYP AI output (purpose does not start with 'pyp_').",
        },
        { status: 400 }
      );
    }

    const { error } = await supabase.from("chapter_ai_outputs").insert({
      chapter_id,
      output_type: purpose,
      output_content: output,
      output_json: jsonContent, // JSON allowed for chapter outputs
      source_resources: selectedResources || [],
      model_used: "gpt-5.1",
    });

    if (error) {
      console.error("❌ Supabase insert error (chapter):", error);
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      table: "chapter_ai_outputs",
      message: "Chapter AI output saved successfully.",
      jsonDetected: !!jsonContent,
    });

  } catch (err: any) {
    console.error("💥 SAVE ROUTE ERROR:", err);

    return NextResponse.json(
      {
        success: false,
        error: err.message,
        message: "Server error while saving output.",
      },
      { status: 500 }
    );
  }
}
