export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { Storage } from "@google-cloud/storage";
import { DocumentProcessorServiceClient } from "@google-cloud/documentai";
import { createClient } from "@supabase/supabase-js";
import path from "path";

/* ------------ CONFIG ------------ */

// GCS buckets for Document AI I/O
const GCS_INPUT_BUCKET = "edtec-docai-input";
const GCS_OUTPUT_BUCKET = "edtec-docai-output";

// Your OCR processor (Document OCR)
const PROCESSOR_NAME =
  "projects/354603347834/locations/us/processors/4ac7e5026947ae81";

// Supabase server client (use service role key here)
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    : null;

/* ------------ Helpers ------------ */

function getTextFromAnchor(fullText: string, textAnchor: any | undefined) {
  if (!fullText || !textAnchor?.textSegments?.length) return "";
  let out = "";
  for (const seg of textAnchor.textSegments) {
    const start = seg.startIndex ?? 0;
    const end = seg.endIndex ?? 0;
    out += fullText.substring(start, end);
  }
  return out;
}

// Build layout-preserved text from tokens
function buildTextFromShard(docRoot: any): {
  text: string;
  pageCount: number;
} {
  const fullText: string = docRoot.text ?? "";
  const pages: any[] = docRoot.pages ?? [];

  if (!fullText || !pages.length) {
    return { text: fullText || "", pageCount: pages.length };
  }

  let out = "";

  for (const page of pages) {
    let pageText = "";

    for (const token of page.tokens || []) {
      const seg =
        token.layout?.textAnchor?.textSegments?.[0] ??
        token.textAnchor?.textSegments?.[0];
      if (!seg) continue;

      const word = fullText.substring(seg.startIndex, seg.endIndex);
      pageText += word;

      const breakType =
        token.detectedBreak?.type || token.layout?.detectedBreak?.type;

      if (breakType === "SPACE" || breakType === "EOL_SURE_SPACE") {
        pageText += " ";
      } else if (breakType === "LINE_BREAK") {
        pageText += "\n";
      }
    }

    out += pageText + "\n\n--- PAGE BREAK ---\n\n";
  }

  return { text: out, pageCount: pages.length };
}

type ExtractedTable = {
  page: number;
  header: string[] | null;
  rows: string[][];
};

function extractTablesFromShard(docRoot: any): ExtractedTable[] {
  const fullText: string = docRoot.text ?? "";
  const pages: any[] = docRoot.pages ?? [];

  const tablesJson: ExtractedTable[] = [];

  if (!fullText || !pages.length) return tablesJson;

  pages.forEach((page, pageIndex) => {
    for (const table of page.tables || []) {
      const headerRows = table.headerRows || [];
      const bodyRows = table.bodyRows || [];

      const header: string[] | null = headerRows.length
        ? headerRows[0].cells.map((cell: any) =>
            getTextFromAnchor(fullText, cell.layout?.textAnchor)
              .replace(/\s+/g, " ")
              .trim()
          )
        : null;

      const rows: string[][] = [];

      for (const row of bodyRows) {
        const rowCells: string[] = row.cells.map((cell: any) =>
          getTextFromAnchor(fullText, cell.layout?.textAnchor)
            .replace(/\s+/g, " ")
            .trim()
        );
        rows.push(rowCells);
      }

      tablesJson.push({
        page: pageIndex + 1,
        header,
        rows,
      });
    }
  });

  return tablesJson;
}

type Heading = {
  line: string;
  lineIndex: number;
  level: 1 | 2;
};

function detectHeadings(cleanText: string): Heading[] {
  const lines = cleanText.split(/\r?\n/);
  const headings: Heading[] = [];

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) return;
    if (line.length > 120) return;

    const letters = line.replace(/[^A-Za-z]/g, "");
    const uppers = line.replace(/[^A-Z]/g, "");
    const upperRatio =
      letters.length > 0 ? uppers.length / letters.length : 0;

    const isAllCapsLike = upperRatio > 0.8 && line.length <= 80;
    const startsWithChapter = /^(chapter|unit|module)\b/i.test(line);

    if (isAllCapsLike || startsWithChapter) {
      const isMain = startsWithChapter || line.length <= 40;
      headings.push({
        line,
        lineIndex: idx,
        level: isMain ? 1 : 2,
      });
    }
  });

  return headings;
}

type ListItem = {
  line: string;
  lineIndex: number;
  marker: string;
  content: string;
  kind: "numbered" | "bullet";
};

function detectLists(cleanText: string): ListItem[] {
  const lines = cleanText.split(/\r?\n/);
  const listItems: ListItem[] = [];
  const listRegex =
    /^(\s*)(\d+(\.\d+)*|\(?[ivxlcdm]+\)|\(?[a-zA-Z]\)|[•·\-–])\s+(.+)/i;

  lines.forEach((rawLine, idx) => {
    const match = rawLine.match(listRegex);
    if (!match) return;
    const marker = match[2];
    const content = match[4].trim();
    if (!content) return;

    const isBullet = /^[•·\-–]$/.test(marker);

    listItems.push({
      line: rawLine.trim(),
      lineIndex: idx,
      marker,
      content,
      kind: isBullet ? "bullet" : "numbered",
    });
  });

  return listItems;
}

function cleanTextBasic(rawText: string): string {
  let txt = rawText || "";

  // join hyphenated line breaks
  txt = txt.replace(/-\n(?=[a-z])/gi, "");

  // normalize newlines
  txt = txt.replace(/\r/g, "");

  // compress 3+ blank lines to 2
  txt = txt.replace(/\n{3,}/g, "\n\n");

  return txt;
}

/* ------------ MAIN ROUTE ------------ */

export async function POST(req: Request) {
  try {
    const { file_url, content_id, chapter_id } = await req.json();

    if (!file_url || !content_id) {
      return NextResponse.json(
        { error: "Missing file_url or content_id" },
        { status: 400 }
      );
    }

    console.log("▶️ /api/parse-pdf", { file_url, content_id });

    // Init Google clients
    const keyFile = path.join(process.cwd(), "keys/document-ai-key.json");
    const storage = new Storage({ keyFilename: keyFile });
    const docAi = new DocumentProcessorServiceClient({ keyFile });

    // Download PDF
    const fileRes = await fetch(file_url);
    const pdfBytes = Buffer.from(await fileRes.arrayBuffer());

    const inputPath = `input/${content_id}.pdf`;
    await storage.bucket(GCS_INPUT_BUCKET).file(inputPath).save(pdfBytes);

    console.log("📤 Uploaded to GCS:", inputPath);

    // Batch process with Document AI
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
          gcsUri: `gs://${GCS_OUTPUT_BUCKET}/output-${content_id}/`,
        },
      },
    });

    console.log("⏳ Batch processing started...");
    await operation.promise();
    console.log("✅ Batch processing completed.");

    // Read output shards
    const outputPrefix = `output-${content_id}/`;

    const [files] = await storage.bucket(GCS_OUTPUT_BUCKET).getFiles({
      prefix: outputPrefix,
    });

    if (!files.length) {
      throw new Error("No output files generated by Document AI.");
    }

    let rawTextParts: string[] = [];
    let totalPages = 0;
    let allTables: ExtractedTable[] = [];

    for (const f of files) {
      if (!f.name.endsWith(".json")) continue;

      const data = await f.download();
      const json = JSON.parse(data.toString());

      const { text, pageCount } = buildTextFromShard(json);
      rawTextParts.push(text);
      totalPages += pageCount;

      const tablesJson = extractTablesFromShard(json);
      allTables.push(...tablesJson);
    }

    const rawText = rawTextParts.join("\n\n");
    const cleanText = cleanTextBasic(rawText);

    const headings = detectHeadings(cleanText);
    const lists = detectLists(cleanText);

    console.log("📝 Final clean text length:", cleanText.length);

    // Update contents.extracted_text
    if (supabase) {
      const { error: updErr } = await supabase
        .from("contents")
        .update({
          extracted_text: cleanText,
          file_type: "pdf", // optional, since you already track this
        })
        .eq("id", content_id);

      if (updErr) {
        console.error("❌ Supabase update error:", updErr);
      } else {
        console.log("✅ Updated contents.extracted_text for", content_id);
      }
    } else {
      console.warn(
        "⚠️ Supabase not configured; skipping DB update. Check env vars."
      );
    }

    /* ---------- RAG INDEXING STARTS HERE ---------- */

try {
  console.log("🧠 Sending extracted text for vector indexing...");

  // Auto-detect base URL like reindex does
const baseUrl = req instanceof Request
  ? new URL(req.url).origin
  : process.env.NEXT_PUBLIC_BASE_URL;

const internalUrl = `${baseUrl}/api/index-content`;

const indexRes = await fetch(internalUrl, {

      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chapterId: chapter_id,         // YOU MUST GET chapter_id earlier
        contentId: content_id,
        sourceType: "pdf",
        sourceName: "PDF - " + content_id,
        text: cleanText,
      }),
    }
  );

  const indexJson = await indexRes.json();

  if (!indexRes.ok) {
    console.error("❌ Indexing error:", indexJson);
  } else {
    console.log(
      `✅ Indexed ${indexJson.inserted} chunks for content ${content_id}`
    );
  }
} catch (err) {
  console.error("❌ Failed to call /api/index-content:", err);
}

/* ---------- RAG INDEXING ENDS HERE ---------- */
const structure = {
      pages: totalPages,
      headings,
      lists,
      tables: allTables,
    };

    return NextResponse.json({
      success: true,
      content_id,
      pages: totalPages,
      preview: cleanText.substring(0, 1000),
      extracted_text: cleanText,
      structure,
    });
  } catch (err: any) {
    console.error("❌ OCR ERROR:", err);
    return NextResponse.json(
      { error: err.message || "OCR failed" },
      { status: 500 }
    );
  }
}
