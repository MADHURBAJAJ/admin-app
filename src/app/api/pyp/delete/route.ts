import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const {
      id, // PYP ID (only for PYP-level deletes)
      question_id,
      delete_question_mapping = false,
      delete_pdf = false,
      delete_extracted = false,
      delete_reconstructed = false,
    } = body;

    const supabase = supabaseServer;

    console.log("🧨 DELETE API PAYLOAD:", body);


    /* --------------------------------------------------------------------
       0️⃣ DELETE QUESTION ANALYSIS + TOPIC MAPPING (SAFE)
       Used by MapTab — NEVER touches PYP / PDF
    -------------------------------------------------------------------- */
    if (delete_question_mapping === true) {
      if (!question_id) {
        return NextResponse.json(
          { success: false, error: "Missing question_id" },
          { status: 400 }
        );
      }

      // 1. Delete analysis text
      await supabase
        .from("pyp_question_analysis")
        .delete()
        .eq("question_id", question_id);

      // 2. Delete topic index mapping
      await supabase
        .from("exam_topic_index")
        .delete()
        .eq("question_id", question_id);

      return NextResponse.json({
        success: true,
        deleted: "question_mapping",
        question_id,
      });
    }

    /* --------------------------------------------------------------------
       From here onward → PYP-level operations REQUIRE id
    -------------------------------------------------------------------- */
    if (!id) {
      return NextResponse.json(
        { success: false, error: "Missing id" },
        { status: 400 }
      );
    }

    // Fetch paper details (needed for PDF delete)
    const { data: paper, error: fetchErr } = await supabase
      .from("pyp_papers")
      .select("storage_path")
      .eq("id", id)
      .single();

    if (fetchErr || !paper) {
      return NextResponse.json(
        { success: false, error: "Paper not found" },
        { status: 404 }
      );
    }

    /* --------------------------------------------------------------------
       1️⃣ DELETE RECONSTRUCTED OUTPUT (AI GENERATED)
    -------------------------------------------------------------------- */
    if (delete_reconstructed === true) {
      await supabase.from("pyp_ai_outputs").delete().eq("pyp_id", id);

      await supabase
        .from("pyp_papers")
        .update({
          reconstructed_status: "NOT_STARTED",
          reconstructed_log: null,
        })
        .eq("id", id);
    }

    /* --------------------------------------------------------------------
       2️⃣ DELETE EXTRACTED OCR TEXT
    -------------------------------------------------------------------- */
    if (delete_extracted === true) {
      await supabase
        .from("pyp_papers")
        .update({
          raw_text: null,
          tables: null,
          extraction_status: "NOT_STARTED",
          progress_log: null,
          extracted_preview: null,
        })
        .eq("id", id);
    }

    /* --------------------------------------------------------------------
       3️⃣ DELETE PDF (FULL DESTRUCTIVE DELETE)
       ⚠️ Requires explicit confirmation
    -------------------------------------------------------------------- */
    if (delete_pdf === true && body.confirm === "DELETE_PYP") {
      if (paper.storage_path) {
        await supabase.storage
          .from("pyp-raw-pdfs")
          .remove([paper.storage_path]);
      }

      await supabase.from("pyp_ai_outputs").delete().eq("pyp_id", id);
      await supabase.from("pyp_papers").delete().eq("id", id);

      return NextResponse.json({
        success: true,
        deleted: "pdf_and_all",
      });
    }

    /* --------------------------------------------------------------------
       Partial success response
    -------------------------------------------------------------------- */
    return NextResponse.json({
      success: true,
      deleted: {
        reconstructed: delete_reconstructed,
        extracted: delete_extracted,
      },
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 500 }
    );
  }
}
