import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      id,
      delete_pdf = false,
      delete_extracted = false,
      delete_reconstructed = false,
    } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Missing id" },
        { status: 400 }
      );
    }

    const supabase = supabaseServer;

    // Fetch paper details first (storage_path needed for pdf delete)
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
       Removes from pyp_ai_outputs + resets reconstruction state
    -------------------------------------------------------------------- */
    if (delete_reconstructed) {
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
       Clears raw_text, tables, preview, extraction flags
    -------------------------------------------------------------------- */
    if (delete_extracted) {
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
       3️⃣ DELETE PDF (FULL CASCADE)
       This is a destructive delete:
       - deletes PDF file
       - deletes pyp_ai_outputs
       - deletes DB row completely
    -------------------------------------------------------------------- */
    if (delete_pdf) {
      if (paper.storage_path) {
        await supabase.storage
          .from("pyp-raw-pdfs")
          .remove([paper.storage_path]);
      }

      // Remove generated outputs also
      await supabase.from("pyp_ai_outputs").delete().eq("pyp_id", id);

      // Finally remove the main row
      await supabase.from("pyp_papers").delete().eq("id", id);

      return NextResponse.json({
        success: true,
        deleted: "pdf_and_all",
      });
    }

    /* --------------------------------------------------------------------
       If no full delete, return success for partial updates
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
