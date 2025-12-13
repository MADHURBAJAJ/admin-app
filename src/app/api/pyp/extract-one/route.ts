import { NextRequest, NextResponse } from "next/server";
import { Storage } from "@google-cloud/storage";
import { DocumentProcessorServiceClient } from "@google-cloud/documentai";
import path from "path";
import { supabaseServer } from "@/lib/supabaseServer";

/* ------------------------------------------
   CONFIG
------------------------------------------- */
const GCS_INPUT_BUCKET = "edtec-docai-input";
const GCS_OUTPUT_BUCKET = "edtec-docai-output";

const PROCESSOR_NAME =
  "projects/354603347834/locations/us/processors/4ac7e5026947ae81";

const keyFile = path.join(process.cwd(), "keys/document-ai-key.json");
const storage = new Storage({ keyFilename: keyFile });
const docAi = new DocumentProcessorServiceClient({ keyFile });

/* ------------------------------------------
   HELPERS
------------------------------------------- */

type ExtractedTable = {
  page: number;
  header: string[] | null;
  rows: string[][];
};

function getTextFromAnchor(fullText: string, textAnchor: any) {
  if (!textAnchor?.textSegments) return "";
  let out = "";
  for (const seg of textAnchor.textSegments) {
    out += fullText.substring(seg.startIndex ?? 0, seg.endIndex ?? 0);
  }
  return out;
}

function buildTextFromShard(docRoot: any): { text: string; pageCount: number } {
  const fullText = docRoot.text ?? "";
  const pages = docRoot.pages ?? [];
  let output = "";
  let pageCount = 0;

  for (const page of pages) {
    pageCount++;
    let pageText = "";

    for (const token of page.tokens ?? []) {
      const seg =
        token.layout?.textAnchor?.textSegments?.[0] ??
        token.textAnchor?.textSegments?.[0];

      if (!seg) continue;

      pageText += fullText.substring(seg.startIndex, seg.endIndex);

      const breakType =
        token.detectedBreak?.type || token.layout?.detectedBreak?.type;

      if (breakType === "SPACE" || breakType === "EOL_SURE_SPACE") pageText += " ";
      else if (breakType === "LINE_BREAK") pageText += "\n";
    }

    output += pageText + "\n\n--- PAGE BREAK ---\n\n";
  }

  return { text: output, pageCount };
}

function extractTablesFromShard(docRoot: any): ExtractedTable[] {
  const fullText = docRoot.text ?? "";
  const pages = docRoot.pages ?? [];
  const tables: ExtractedTable[] = [];

  pages.forEach((page: any, idx: number) => {
    for (const table of page.tables ?? []) {
      const headerRows = table.headerRows ?? [];
      const bodyRows = table.bodyRows ?? [];

      const header = headerRows.length
        ? headerRows[0].cells.map((c: any) =>
            getTextFromAnchor(fullText, c.layout?.textAnchor)
              .replace(/\s+/g, " ")
              .trim()
          )
        : null;

      const rows = bodyRows.map((row: any) =>
        row.cells.map((c: any) =>
          getTextFromAnchor(fullText, c.layout?.textAnchor)
            .replace(/\s+/g, " ")
            .trim()
        )
      );

      tables.push({ page: idx + 1, header, rows });
    }
  });

  return tables;
}

function cleanTextBasic(raw: string) {
  let t = raw || "";
  t = t.replace(/-\n(?=[a-z])/gi, "");
  t = t.replace(/\r/g, "");
  t = t.replace(/\n{3,}/g, "\n\n");
  return t;
}

/* ------------------------------------------
   MAIN ROUTE
------------------------------------------- */

export async function POST(req: NextRequest) {
  let paper_id: string | null = null;

  try {
    const body = await req.json();
    paper_id = body.paper_id;

    if (!paper_id) {
      return NextResponse.json(
        { error: "paper_id missing" },
        { status: 400 }
      );
    }

    const supabase = supabaseServer;

    await supabase
      .from("pyp_papers")
      .update({
        extraction_status: "PROCESSING",
        progress_log: "Starting OCR...",
      })
      .eq("id", paper_id);

    const { data: paper, error: fetchErr } = await supabase
      .from("pyp_papers")
      .select("*")
      .eq("id", paper_id)
      .single();

    if (fetchErr) throw fetchErr;
    if (!paper?.storage_path)
      throw new Error("storage_path missing in pyp_papers");

    const { data: file, error: downloadErr } = await supabase.storage
      .from("pyp-raw-pdfs")
      .download(paper.storage_path);

    if (downloadErr) throw downloadErr;

    const pdfBytes = Buffer.from(await file.arrayBuffer());
    const inputPath = `pyp-${paper_id}.pdf`;

    await storage.bucket(GCS_INPUT_BUCKET).file(inputPath).save(pdfBytes);

    await supabase
      .from("pyp_papers")
      .update({
        progress_log: "Uploaded to GCS. Starting DocAI...",
      })
      .eq("id", paper_id);

    const [operation] = await docAi.batchProcessDocuments({
      name: PROCESSOR_NAME,
      inputDocuments: {
        gcsDocuments: {
          documents: [
            {
              gcsUri: `gs://${GCS_INPUT_BUCKET}/${inputPath}`,
              mimeType: "application/pdf",
            },
          ],
        },
      },
      documentOutputConfig: {
        gcsOutputConfig: {
          gcsUri: `gs://${GCS_OUTPUT_BUCKET}/pyp-out-${paper_id}/`,
        },
      },
    });

    await operation.promise();

    await supabase
      .from("pyp_papers")
      .update({
        progress_log: "DocAI finished. Parsing text...",
      })
      .eq("id", paper_id);

    const prefix = `pyp-out-${paper_id}/`;
    const [files] = await storage
      .bucket(GCS_OUTPUT_BUCKET)
      .getFiles({ prefix });

    let text = "";
    let totalPages = 0;
    let allTables: ExtractedTable[] = [];

    for (const f of files) {
      if (!f.name.endsWith(".json")) continue;
      const json = JSON.parse((await f.download()).toString());
      const { text: part, pageCount } = buildTextFromShard(json);
      text += part;
      totalPages += pageCount;
      allTables.push(...extractTablesFromShard(json));
    }

    const clean = cleanTextBasic(text);

    await supabase
      .from("pyp_papers")
      .update({
        raw_text: clean,
        pages: totalPages,
        tables: allTables,
        extraction_status: "DONE",
        progress_log: "Extraction completed.",
        extracted_preview: clean.substring(0, 3000),

        // ⭐ Automatically start reconstruction
        reconstructed_status: "PROCESSING",
        reconstructed_log: "Waiting for AI reconstruction…",
      })
      .eq("id", paper_id);

    // 🔥 Trigger AI auto-reconstruction in background (non-blocking)
    fetch(`${process.env.NEXT_PUBLIC_BASE_URL}/api/pyp/auto-reconstruct`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pyp_id: paper_id }),
    }).catch((err) =>
      console.error("❌ Failed to trigger auto reconstruction:", err)
    );

    return NextResponse.json({
      success: true,
      paper_id,
      pages: totalPages,
      preview: clean.substring(0, 500),
    });
  } catch (err: any) {
    console.error("❌ extract-one ERROR:", err);

    if (paper_id) {
      try {
        await supabaseServer
          .from("pyp_papers")
          .update({
            extraction_status: "FAILED",
            reconstructed_status: "FAILED",
            progress_log: err.message,
            reconstructed_log: "Extraction failed → cannot reconstruct.",
          })
          .eq("id", paper_id);
      } catch {}
    }

    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
