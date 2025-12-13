import { NextRequest, NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";

// -------------------------------
// Utility: Safe Storage Path
// -------------------------------
function generateStoragePath({
  course_id,
  level_id,
  group_id,
  paper_id,
  subject_id,
  exam_year,
  exam_month,
  attempt_label,
  filename,
}: any) {
  const cleanName = filename.replace(/\s+/g, "-").toLowerCase();
  const timestamp = Date.now();

  return (
    `${course_id}/` +
    `${level_id || "no-level"}/` +
    `${group_id || "no-group"}/` +
    `${paper_id || "no-paper"}/` +
    `${subject_id || "no-subject"}/` +
    `${exam_year}-${exam_month}-${attempt_label}-${timestamp}-${cleanName}`
  );
}

// -------------------------------
// POST — MULTI FILE UPLOAD HANDLER
// -------------------------------
export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();

    // ---------- BASIC FIELDS ----------
    const course_id = form.get("course_id") as string;
    const level_id = form.get("level_id") as string | null;
    const group_id = form.get("group_id") as string | null;
    const paper_id = form.get("paper_id") as string | null;
    const subject_id = form.get("subject_id") as string | null;

    const exam_year = form.get("exam_year") as string;
    const exam_month = form.get("exam_month") as string;
    const exam_type = form.get("exam_type") as string;
    const attempt_label = form.get("attempt_label") as string;

    if (!course_id || !exam_year) {
      return NextResponse.json(
        { error: "Missing required fields: course_id or exam_year" },
        { status: 400 }
      );
    }

    // MULTI FILE SUPPORT
    const files = form.getAll("file") as File[];
    if (files.length === 0) {
      return NextResponse.json(
        { error: "No files uploaded" },
        { status: 400 }
      );
    }

    const supabase = supabaseServer;

    const uploadedRecords = [];

    // -----------------------------------------
    // PROCESS EACH FILE
    // -----------------------------------------
    for (const file of files) {
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      // Generate a proper storage path
      const storagePath = generateStoragePath({
        course_id,
        level_id,
        group_id,
        paper_id,
        subject_id,
        exam_year,
        exam_month,
        attempt_label,
        filename: file.name,
      });

      // -----------------------------------------
      // UPLOAD TO SUPABASE STORAGE
      // -----------------------------------------
      const { error: uploadErr } = await supabase.storage
        .from("pyp-raw-pdfs")
        .upload(storagePath, buffer, {
          contentType: "application/pdf",
          upsert: true,
        });

      if (uploadErr) {
        console.error("Storage upload failed:", uploadErr);
        return NextResponse.json(
          { error: "Failed to upload file to storage" },
          { status: 500 }
        );
      }

      // -----------------------------------------
      // INSERT DB ROW
      // -----------------------------------------
      const { data: inserted, error: dbErr } = await supabase
        .from("pyp_papers")
        .insert({
          course_id,
          level_id,
          group_id,
          paper_id,
          subject_id,

          exam_year: Number(exam_year),
          exam_month: Number(exam_month),
          exam_type,
          attempt_label,

          storage_path: storagePath,
          raw_text: null,
          extraction_status: "PENDING",
          meta: {}, // empty JSON
        })
        .select("*")
        .single();

      if (dbErr) {
        console.error("DB insert failed:", dbErr);
        return NextResponse.json(
          { error: "DB Insert Failed" },
          { status: 500 }
        );
      }

      uploadedRecords.push(inserted);
    }

    return NextResponse.json({
      success: true,
      message: "Files uploaded successfully",
      count: uploadedRecords.length,
      records: uploadedRecords,
    });
  } catch (err: any) {
    console.error("Upload API Crash:", err);
    return NextResponse.json(
      { error: "Unexpected server error", detail: err.message },
      { status: 500 }
    );
  }
}
