export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { Storage } from "@google-cloud/storage";
import { DocumentProcessorServiceClient } from "@google-cloud/documentai";
import { createClient } from "@supabase/supabase-js";
import path from "path";
import crypto from "crypto";
import { openai } from "@/lib/openai";

/* ------------ CONFIG ------------ */

const GCS_INPUT_BUCKET = "edtec-docai-input";
const GCS_OUTPUT_BUCKET = "edtec-docai-output";

const PROCESSOR_NAME =
  "projects/354603347834/locations/us/processors/4ac7e5026947ae81";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase =
  SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY
    ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)
    : null;

/* ------------ Types ------------ */

type ExtractedTable = {
  page: number;
  header: string[] | null;
  rows: string[][];
};

type Heading = {
  line: string;
  lineIndex: number;
  level: 1 | 2;
};

type ListItem = {
  line: string;
  lineIndex: number;
  marker: string;
  content: string;
  kind: "numbered" | "bullet";
};

/* ------------ Low-level helpers ------------ */

function sleep(ms: number) {
  return new Promise((res) => setTimeout(res, ms));
}

async function withRetry<T>(
  fn: () => Promise<T>,
  label: string,
  maxAttempts = 3
): Promise<T> {
  let attempt = 0;
  let delay = 1000;

  while (true) {
    try {
      return await fn();
    } catch (err) {
      attempt++;
      console.warn(`⚠️ [${label}] attempt ${attempt} failed:`, err);
      if (attempt >= maxAttempts) {
        console.error(`❌ [${label}] giving up after ${attempt} attempts`);
        throw err;
      }
      await sleep(delay);
      delay *= 2;
    }
  }
}

function hashBufferOrString(input: string | Buffer): string {
  const h = crypto.createHash("sha256");

  if (typeof input === "string") {
    h.update(input, "utf8");
  } else {
    h.update(input as Buffer);
  }

  return h.digest("hex");
}


/* ------------ DOC AI extraction helpers ------------ */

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

/* ------------ V2 text cleaning helpers ------------ */

function normalizeLigatures(text: string): string {
  return text
    .replace(/ﬁ/g, "fi")
    .replace(/ﬂ/g, "fl")
    .replace(/ﬀ/g, "ff")
    .replace(/ﬃ/g, "ffi")
    .replace(/ﬄ/g, "ffl")
    .replace(/\u00A0/g, " ");
}

function fixHyphenation(text: string): string {
  return text.replace(/([a-z])-\n([a-z])/gi, "$1$2");
}

function mergeBrokenLines(text: string): string {
  const lines = text.split(/\r?\n/);
  const merged: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    if (i < lines.length - 1) {
      const next = lines[i + 1];

      const lineTrim = line.trimEnd();
      const nextTrim = next.trimStart();

      const endsWithPunctuation = /[.!?:"'»)]$/.test(lineTrim);
      const nextStartsLower =
        /^[a-z0-9(]/.test(nextTrim) || nextTrim.startsWith("–");

      if (!endsWithPunctuation && nextTrim && nextStartsLower) {
        line = lineTrim + " " + nextTrim;
        i++;
      }
    }

    merged.push(line);
  }

  return merged.join("\n");
}

function stripPageNumbers(text: string): string {
  return text
    .replace(/^\s*page\s+\d+\s*$/gim, "")
    .replace(/^\s*\d+\s*$/gm, "");
}

// Strip ICAI-specific watermarks & parsed-page markers
function stripIcaWatermarks(text: string): string {
  return text
    .replace(
      /©?\s*The Institute of Chartered Accountants of India.*$/gim,
      ""
    )
    .replace(/<PARSED TEXT FOR PAGE:\s*\d+\s*\/\s*\d+>/gim, "")
    .replace(/BOARD OF STUDIES(?:[\s\S]*?)?/gi, "");
}

// Remove very frequent short "noise" lines
function removeFrequentNoiseLines(text: string, threshold = 3): string {
  const lines = text.split(/\r?\n/);

  const counts: Record<string, number> = {};
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.length > 80) continue;
    counts[line] = (counts[line] || 0) + 1;
  }

  const noise = new Set<string>(
    Object.entries(counts)
      .filter(([, count]) => count >= threshold)
      .map(([line]) => line)
  );

  const cleaned = lines.filter((raw) => {
    const line = raw.trim();
    if (!line) return true;
    if (noise.has(line)) return false;
    return true;
  });

  return cleaned.join("\n");
}

// Remove adjacent duplicate lines (helps with 2-column double OCR)
function dedupeAdjacentLines(text: string): string {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];

  let last = "";
  for (const raw of lines) {
    const line = raw;
    const trimmed = line.trim();
    if (trimmed && trimmed === last.trim()) {
      continue; // skip duplicate
    }
    out.push(line);
    if (trimmed) last = line;
  }

  return out.join("\n");
}

function normalizeWhitespace(text: string): string {
  let t = text;
  t = t.replace(/\r/g, "");
  t = t.replace(/\n{3,}/g, "\n\n");
  t = t.replace(/[ \t]{2,}/g, " ");
  return t;
}

function cleanTextAdvanced(rawText: string): string {
  let txt = rawText || "";

  txt = normalizeLigatures(txt);
  txt = fixHyphenation(txt);

  const pages = txt.split(/\n?\s*--- PAGE BREAK ---\s*\n?/);

  const cleanedPages = pages.map((p) => {
    let pageText = p;
    pageText = stripPageNumbers(pageText);
    pageText = mergeBrokenLines(pageText);
    return pageText.trim();
  });

  txt = cleanedPages.join("\n\n--- PAGE BREAK ---\n\n");

  txt = removeFrequentNoiseLines(txt);
  txt = stripIcaWatermarks(txt);
  txt = dedupeAdjacentLines(txt);
  txt = normalizeWhitespace(txt);

  return txt.trim();
}

/* ------------ Heading & list detection ------------ */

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

    const isTitleCase =
      /^[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*$/.test(line) && line.length <= 60;

    if (isAllCapsLike || startsWithChapter || isTitleCase) {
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

/* ------------ Table → Markdown reconstruction ------------ */

function tablesToMarkdownByPage(tables: ExtractedTable[]): string[] {
  const byPage: Record<number, string[]> = {};

  tables.forEach((t, idx) => {
    const page = t.page;
    if (!byPage[page]) byPage[page] = [];

    const tableIndex = idx + 1;
    let md = `\n\nTable ${tableIndex} (Page ${page})\n`;

    if (t.header && t.header.length > 0) {
      md += `| ${t.header.join(" | ")} |\n`;
      md += `| ${t.header.map(() => "---").join(" | ")} |\n`;
    }

    for (const row of t.rows) {
      md += `| ${row.join(" | ")} |\n`;
    }

    byPage[page].push(md);
  });

  const maxPage = Math.max(0, ...tables.map((t) => t.page));
  const perPageMd: string[] = [];
  for (let p = 1; p <= maxPage; p++) {
    perPageMd[p] = (byPage[p] || []).join("\n");
  }
  return perPageMd;
}

function injectTablesIntoTextByPage(
  cleanText: string,
  tables: ExtractedTable[]
): string {
  if (!tables.length) return cleanText;

  const pages = cleanText.split(/\n?\s*--- PAGE BREAK ---\s*\n?/);
  const tableMdByPage = tablesToMarkdownByPage(tables);

  const mergedPages = pages.map((pageText, idx) => {
    const pageNumber = idx + 1;
    const tablesMd = tableMdByPage[pageNumber];
    if (!tablesMd) return pageText;
    return `${pageText}\n\n${tablesMd}`;
  });

  return mergedPages.join("\n\n--- PAGE BREAK ---\n\n");
}

/* ------------ Semantic chunking for AI cleaner ------------ */

function semanticChunkText(
  text: string,
  maxChars = 8000,
  softMin = 3000
): string[] {
  const paragraphs = text.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    const p = para.trim();
    if (!p) continue;

    const candidate = current ? current + "\n\n" + p : p;

    if (candidate.length > maxChars) {
      if (current.length >= softMin) {
        chunks.push(current);
        current = p;
      } else {
        for (let i = 0; i < p.length; i += maxChars) {
          chunks.push(p.slice(i, i + maxChars));
        }
        current = "";
      }
    } else {
      current = candidate;
    }
  }

  if (current.trim()) {
    chunks.push(current);
  }

  return chunks;
}

/* ------------ Parallel AI cleaner + chunk cache ------------ */

const CLEANING_SYSTEM_PROMPT = `
You are an expert in reconstructing clean, structured academic content from OCR text for Indian CA, CS, CMA exams.

You MUST:
- Fix broken lines and incomplete sentences.
- Merge lines into full paragraphs.
- Remove unwanted line breaks inside sentences.
- Remove duplicated words due to OCR.
- Fix hyphenated line breaks ("consoli-\\ndation" → "consolidation").
- Remove page numbers, repetitive headers/footers like "STUDY MATERIAL", "BOARD OF STUDIES", "ICAI", etc.
- Preserve ALL meaningful content. Do NOT summarise or shorten.
- Preserve headings and subheadings.
- Preserve bullet and numbered lists with proper indentation.
- Preserve Markdown tables as they appear (| col1 | col2 | ... |).
- Do NOT add explanations, comments, or meta text. Only return the cleaned content.
`;

async function cleanChunkWithAI(chunk: string): Promise<string> {
  const completion = await withRetry(
    () =>
      openai.chat.completions.create({
        model: "gpt-4.1",
        temperature: 0.1,
        messages: [
          { role: "system", content: CLEANING_SYSTEM_PROMPT },
          {
            role: "user",
            content:
              "Clean and normalize the following OCR text. Return only the cleaned text:\n\n" +
              chunk,
          },
        ],
        max_tokens: 4096,
      }),
    "ai-cleaner-chunk"
  );

  const out = completion.choices[0]?.message?.content ?? "";
  return out.trim();
}

async function cleanTextWithAIParallel(
  rawText: string,
  maxCharsPerChunk = 8000,
  concurrency = 4
): Promise<string> {
  const chunks = semanticChunkText(rawText, maxCharsPerChunk);
  if (!chunks.length) return "";

  console.log(
    `🧹 [AI CLEANER] ${chunks.length} chunks (maxChars=${maxCharsPerChunk}, concurrency=${concurrency})`
  );

  const results: string[] = new Array(chunks.length);
  let idxGlobal = 0;

  async function worker(workerId: number) {
    while (true) {
      const current = idxGlobal++;
      if (current >= chunks.length) break;

      const chunk = chunks[current];
      console.log(
        `🧩 [AI CLEANER] Worker ${workerId} processing chunk ${current + 1}/${
          chunks.length
        } (len=${chunk.length})`
      );

      const chunkHash = hashBufferOrString(chunk);

      // 🔹 Chunk-level cache: ai_clean_cache
      if (supabase) {
        try {
          const { data: cached, error: cacheErr } = await supabase
            .from("ai_clean_cache")
            .select("cleaned_output")
            .eq("chunk_hash", chunkHash)
            .maybeSingle();

          if (!cacheErr && cached?.cleaned_output) {
            console.log(
              `⚡ [AI CLEANER] Chunk cache hit for hash=${chunkHash.slice(
                0,
                10
              )}...`
            );
            results[current] = cached.cleaned_output;
            continue;
          }
        } catch (err) {
          console.warn("⚠️ [AI CLEANER] Chunk cache lookup failed:", err);
        }
      }

      try {
        const cleaned = await cleanChunkWithAI(chunk);
        results[current] = cleaned;

        if (supabase) {
          try {
            await supabase
              .from("ai_clean_cache")
              .insert({ chunk_hash: chunkHash, cleaned_output: cleaned });
          } catch (err) {
            console.warn(
              "⚠️ [AI CLEANER] Failed to insert chunk cache (likely duplicate):",
              err
            );
          }
        }
      } catch (err) {
        console.error(
          `❌ [AI CLEANER] Chunk ${current + 1} failed permanently:`,
          err
        );
        results[current] = chunk; // fallback to original
      }
    }
  }

  const workerCount = Math.min(concurrency, chunks.length);
  const workers = [];
  for (let i = 0; i < workerCount; i++) {
    workers.push(worker(i + 1));
  }

  await Promise.all(workers);

  return results.join("\n\n");
}

/* ------------ MAIN ROUTE (V4.3) ------------ */

export async function POST(req: Request) {
  try {
    const { file_url, content_id, chapter_id } = await req.json();

    if (!file_url || !content_id) {
      return NextResponse.json(
        { error: "Missing file_url or content_id" },
        { status: 400 }
      );
    }

    console.log("▶️ /api/parse-pdf (V4.3)", {
      file_url,
      content_id,
      chapter_id,
    });

    const baseUrl =
      req instanceof Request
        ? new URL(req.url).origin
        : process.env.NEXT_PUBLIC_BASE_URL;

    const keyFile = path.join(process.cwd(), "keys/document-ai-key.json");
    const storage = new Storage({ keyFilename: keyFile });
    const docAi = new DocumentProcessorServiceClient({
      keyFilename: keyFile,
    });

    /* 1) DOWNLOAD PDF */

    const fileRes = await fetch(file_url);
    if (!fileRes.ok) {
      throw new Error(
        `Failed to download file from file_url: HTTP ${fileRes.status}`
      );
    }

    const pdfBytes = Buffer.from(await fileRes.arrayBuffer());
    const pdfHash = hashBufferOrString(pdfBytes);

    // 🔹 PDF-level cache: if same content_id + same pdf_hash + extracted_text exists → reuse
    if (supabase) {
      try {
        const { data: existing, error: existingErr } = await supabase
          .from("contents")
          .select(
            "id, pdf_hash, raw_extracted_text, extracted_text, cleaned_hash, chunk_count"
          )
          .eq("id", content_id)
          .maybeSingle();

        if (!existingErr && existing?.pdf_hash === pdfHash && existing.extracted_text) {
          console.log(
            "⚡ [CACHE] PDF hash match + extracted_text found → Reusing cached text and skipping OCR + AI + indexing"
          );

          const reusedText: string = existing.extracted_text;
          const headings = detectHeadings(reusedText);
          const lists = detectLists(reusedText);

          const structure = {
            pages: null,
            headings,
            lists,
            tables: [] as ExtractedTable[],
          };

          return NextResponse.json({
            success: true,
            cached: true,
            content_id,
            pages: null,
            preview: reusedText.substring(0, 1000),
            extracted_text: reusedText,
            structure,
          });
        }
      } catch (err) {
        console.warn("⚠️ [CACHE] Existing contents lookup failed:", err);
      }
    }

    /* 1.5) UPLOAD TO GCS (only if not returned above) */

    const inputPath = `input/${content_id}.pdf`;
    await storage.bucket(GCS_INPUT_BUCKET).file(inputPath).save(pdfBytes);

    console.log("📤 Uploaded to GCS:", inputPath);

    /* 2) RUN DOCUMENT AI OCR */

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

    /* 3) READ DOC AI OUTPUT SHARDS */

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

    /* 4) ADVANCED CLEANING (V2) */

    let cleanText = cleanTextAdvanced(rawText);

    const headings = detectHeadings(cleanText);
    const lists = detectLists(cleanText);

    console.log("📝 [V4.3] Base clean text length:", cleanText.length);

    // Inject reconstructed tables as Markdown at the correct page boundary
    const cleanWithTables = injectTablesIntoTextByPage(cleanText, allTables);

    const rawHash = hashBufferOrString(cleanWithTables);

    // Store raw_extracted_text snapshot (pre-AI cleaner) + hashes
    if (supabase) {
      try {
        const { error: updErr } = await supabase
          .from("contents")
          .update({
            raw_extracted_text: cleanWithTables,
            file_type: "pdf",
            pdf_hash: pdfHash,
            raw_hash: rawHash,
          })
          .eq("id", content_id);

        if (updErr) {
          console.error(
            "❌ Supabase update error (raw_extracted_text + hashes):",
            updErr
          );
        } else {
          console.log(
            "✅ Updated contents.raw_extracted_text/pdf_hash/raw_hash for",
            content_id
          );
        }
      } catch (err) {
        console.error("❌ Supabase raw_extracted_text update failed:", err);
      }
    }

    /* 5) AI CLEANER (PARALLEL, WITH RETRIES + HASH) */

    let finalText = cleanWithTables;
    let finalTextHash: string | null = null;

    try {
      console.log("🤖 [AI CLEANER] Starting parallel cleaning...");
      finalText = await cleanTextWithAIParallel(cleanWithTables, 8000, 4);
      finalTextHash = hashBufferOrString(finalText);

      console.log(
        "🤖 [AI CLEANER] Completed. Final length:",
        finalText.length
      );

      if (supabase) {
        try {
          const { error: updErr2 } = await supabase
            .from("contents")
            .update({
              extracted_text: finalText,
              cleaned_hash: finalTextHash,
            })
            .eq("id", content_id);

          if (updErr2) {
            console.error(
              "❌ Supabase update error (extracted_text/cleaned_hash):",
              updErr2
            );
          } else {
            console.log(
              "✅ Stored AI-cleaned text + cleaned_hash in contents.extracted_text"
            );
          }
        } catch (err) {
          console.error("❌ Supabase extracted_text update failed:", err);
        }
      }
    } catch (err) {
      console.error(
        "❌ [AI CLEANER] Failed. Falling back to base cleaned text:",
        err
      );
      finalText = cleanWithTables;
      finalTextHash = hashBufferOrString(finalText);
    }

    /* 6) RAG INDEXING (SKIP IF CLEANED TEXT IDENTICAL + CHUNKS EXIST) */

    let skipIndexing = false;

    if (supabase && finalTextHash) {
      try {
        const { data: prevRow, error: prevErr } = await supabase
          .from("contents")
          .select("cleaned_hash, chunk_count")
          .eq("id", content_id)
          .maybeSingle();

        if (
          !prevErr &&
          prevRow?.cleaned_hash === finalTextHash &&
          prevRow.chunk_count &&
          prevRow.chunk_count > 0
        ) {
          skipIndexing = true;
          console.log(
            "⚡ [INDEX] Cleaned text unchanged and chunks exist → Skipping RAG indexing"
          );
        }
      } catch (err) {
        console.warn("⚠️ [INDEX] Previous contents lookup failed:", err);
      }
    }

    if (!skipIndexing) {
      try {
        console.log("🧠 Sending final text for vector indexing...");

        const internalUrl = `${baseUrl}/api/index-content`;

        const indexRes = await fetch(internalUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chapterId: chapter_id,
            contentId: content_id,
            sourceType: "pdf",
            sourceName: "PDF - " + content_id,
            text: finalText,
          }),
        });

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
    }

    /* 7) RESPONSE */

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
      preview: finalText.substring(0, 1000),
      extracted_text: finalText,
      structure,
    });
  } catch (err: any) {
    console.error("❌ OCR ERROR (V4.3):", err);
    return NextResponse.json(
      { error: err.message || "OCR failed" },
      { status: 500 }
    );
  }
}
