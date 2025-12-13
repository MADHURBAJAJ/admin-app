export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { OpenAI } from "openai";
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

// ----------------------------------------------------------
// 🧼 PREPROCESSORS
// ----------------------------------------------------------
import { normalizeExtractedText_base } from "@/lib/preprocess/base";
import { normalizeExtractedText_icaiModule } from "@/lib/preprocess/icaiModule";
import { normalizeExtractedText_pyp } from "@/lib/preprocess/pyp";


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
// 🧩 Types
// ----------------------------------------------------------
type SelectedResource = {
  id: string;
  title: string | null;
  content_type: string | null;
  file_path: string | null;
  storage_path?: string | null;
  file_url?: string | null;
  extracted_text: string | null; // PDF / doc text
  transcript_text?: string | null; // YouTube transcript
};

// ----------------------------------------------------------
// 🔧 Helper: Chunk long text
// ----------------------------------------------------------
function chunkText(text: string, chunkSize = 8000): string[] {
  const chunks: string[] = [];
  let index = 0;

  while (index < text.length) {
    chunks.push(text.slice(index, index + chunkSize));
    index += chunkSize;
  }

  return chunks;
}

// ----------------------------------------------------------
// 🧠 Helper: Build smart summary (NORMAL MODE only)
// ----------------------------------------------------------
async function buildSmartSummaryBlock(
  resource: SelectedResource,
  textSource: string
): Promise<string | null> {
  try {
    const MAX_SNIPPET = 5000;
    const snippet = textSource.slice(0, MAX_SNIPPET);

    console.log("🧠 [SUMMARY] Building summary for resource:", {
      id: resource.id,
      title: resource.title,
      snippetLength: snippet.length,
      fullLength: textSource.length,
    });

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0.2,
      max_tokens: 700,
      messages: [
        {
          role: "system",
          content:
            "You are an expert CA Final FR faculty. Given raw transcript/notes, create a compact, high-signal summary block that another AI system will use. Do not talk about yourself; just give the structured content.",
        },
        {
          role: "user",
          content: [
            "Summarize the following content for another AI system that will study this resource.",
            "",
            "Your job:",
            "- Capture core concepts, important definitions, formulas, and exam-relevant ideas.",
            "- Give 5–12 bullet points of key concepts/topics.",
            "- You may use small headings if useful.",
            "- Stay within roughly 300–700 words.",
            "",
            "Content to summarize:",
            "",
            snippet,
          ].join("\n"),
        },
      ],
    });

    const summaryText =
      completion.choices[0]?.message?.content?.toString().trim() || "";

    console.log(
      `🧠 [SUMMARY] Summary generated for ${resource.id}, length: ${summaryText.length}`
    );

    if (!summaryText) return null;

    const block =
      `===== SMART SUMMARY: ${resource.title || resource.id} =====\n` +
      summaryText +
      `\n===== END SUMMARY =====\n`;

    return block;
  } catch (err) {
    console.error("❌ [SUMMARY] Failed to build summary for", resource.id, err);
    return null;
  }
}

// ----------------------------------------------------------
// 🔧 Upload text chunk to OpenAI (as file)
// ----------------------------------------------------------
async function uploadTextChunkAsFile(
  text: string,
  resourceId: string,
  chunkIndex: number
) {
  const tmpPath = path.join(
    "/tmp",
    `${resourceId}_chunk_${chunkIndex}_${Date.now()}.txt`
  );

  fs.writeFileSync(tmpPath, text, "utf8");

  console.log(
    `     ▸ [CHUNK FILE] Saved chunk ${chunkIndex} for resource ${resourceId} to: ${tmpPath}`
  );

  const uploaded = await openai.files.create({
    file: fs.createReadStream(tmpPath),
    purpose: "assistants",
  });

  console.log(
    `📤 [CHUNK FILE] Uploaded chunk ${chunkIndex} → OpenAI File ID: ${uploaded.id}`
  );

  return uploaded.id;
}

// ----------------------------------------------------------
// 🔧 Upload Supabase file (binary → file_search)
// ----------------------------------------------------------
async function uploadSupabaseFile(file_path: string, resourceId: string) {
  console.log(`📦 [FILE] Downloading from Supabase: ${file_path}`);

  const { data: stream, error } = await supabase.storage
    .from("chapter_contents")
    .download(file_path);

  if (error || !stream) {
    console.error("❌ [FILE] Supabase download FAILED:", error);
    return null;
  }

  const ext = path.extname(file_path) || ".pdf";
  const buffer = Buffer.from(await stream.arrayBuffer());
  const tmpPath = path.join("/tmp", `${resourceId}_${Date.now()}${ext}`);

  fs.writeFileSync(tmpPath, buffer);
  console.log("     ▸ [FILE] Saved temp binary file:", tmpPath);

  const uploaded = await openai.files.create({
    file: fs.createReadStream(tmpPath),
    purpose: "assistants",
  });

  console.log("📤 [FILE] Uploaded file → OpenAI File ID:", uploaded.id);
  return uploaded.id;
}

function applyPreprocessor(
  rawText: string,
  purpose: string,
  resource: SelectedResource
): string {
  if (!rawText) return "";

  // 1️⃣ Always run base preprocessor
  let cleaned = normalizeExtractedText_base(rawText);

  // 2️⃣ PYP modes (reconstruct, mapping, etc.)
  if (purpose.startsWith("pyp_")) {
    console.log("🧼 Applying PYP preprocessor for resource", resource.id);
    return normalizeExtractedText_pyp(cleaned);
  }

  // 3️⃣ ICAI Chapter Tree mode
  if (purpose === "interactive_chapter_tree") {
    console.log(
      "🧼 Applying ICAI Module preprocessor (chapter tree mode) for",
      resource.id
    );
    return normalizeExtractedText_icaiModule(cleaned);
  }

  // 4️⃣ ICAI module content (even for normal AI runs)
  if (
    resource.content_type === "icai_module" ||
    resource.title?.toLowerCase().includes("icai")
  ) {
    console.log(
      "🧼 Applying ICAI Module preprocessor (content type match) for",
      resource.id
    );
    cleaned = normalizeExtractedText_icaiModule(cleaned);
  }

  // 5️⃣ Default: just base cleaned
  return cleaned;
}


// ==========================================================
// 🚀 MAIN API ROUTE
// ==========================================================
export async function POST(req: Request) {
  const start = Date.now();

  try {
    // ------------------------------------------------------
    // 🔍 Read body + stream toggle
    // ------------------------------------------------------
    const { searchParams } = new URL(req.url);
    const streamResponse = searchParams.get("stream") === "true";

    const body = await req.json();

    const {
      prompt,
      selectedResources,
      chapter_id,
      purpose,
      pyp_id,
      saveToDb, // currently unused but kept for future
    } = body;

    console.log("\n===============================================");
    console.log("🔥 AI RUN STARTED (V4: Normal + PYP + Chapter Tree)");
    console.log("Purpose:", purpose);
    console.log("Chapter:", chapter_id);
    console.log("PYP ID:", pyp_id);
    console.log("Resources:", selectedResources?.length || 0);
    console.log("Stream response:", streamResponse);
    console.log("===============================================\n");

    if (!prompt || !selectedResources || !purpose) {
      console.error(
        "❌ Missing prompt, selectedResources or purpose in body"
      );
      return NextResponse.json(
        {
          error:
            "Missing prompt, selectedResources or purpose in request body",
        },
        { status: 400 }
      );
    }

    const isPypMode =
      purpose === "pyp_reconstruct" || purpose.startsWith("pyp_");
    const isChapterTreeMode = purpose === "interactive_chapter_tree";

    // ======================================================
    // 1️⃣ PROCESS RESOURCES (text → inline / files)
    // ======================================================
    const fileIds: string[] = [];
    const inlineTexts: string[] = [];

    console.log("\n===============================");
    console.log("📦 BEGIN RESOURCE PROCESSING");
    console.log("===============================\n");

    for (const r of selectedResources as SelectedResource[]) {
      console.log("--------------------------------------------------");
      console.log(`📘 RESOURCE ID: ${r.id}`);
      console.log(`📘 TITLE: ${r.title}`);
      console.log(`📘 CONTENT TYPE: ${r.content_type}`);
      console.log(`📘 FILE PATH: ${r.file_path}`);
      console.log(`📘 extracted_text length: ${r.extracted_text?.length || 0}`);
      console.log(
        `📘 transcript_text length: ${r.transcript_text?.length || 0}`
      );
      console.log("--------------------------------------------------");

      // Decide raw text source (extracted_text or transcript_text)
let textSourceRaw =
  r.extracted_text && r.extracted_text.trim().length > 0
    ? r.extracted_text
    : r.transcript_text && r.transcript_text.trim().length > 0
    ? r.transcript_text
    : null;

// Apply preprocessors if we have text
let textSource: string | null = null;

if (textSourceRaw) {
  textSource = applyPreprocessor(textSourceRaw, purpose, r);

  console.log(`🧼 [${r.id}] Preprocessing completed.`);
  console.log(`    ▸ Before: ${textSourceRaw.length} chars`);
  console.log(`    ▸ After : ${textSource.length} chars`);
}


      // ============================================
      // 🎯 BRANCH A: PYP MODE (INLINE ONLY)
      // ============================================
      if (isPypMode && purpose === "pyp_reconstruct") {
        console.log(
          "🎯 PYP MODE ACTIVE (pyp_reconstruct): inline-only, no summary, no files."
        );

        if (!textSource) {
          console.log(
            `⛔ [${r.id}] PYP MODE: NO extracted_text/transcript_text — resource skipped.`
          );
          continue;
        }

        const chunks = chunkText(textSource);
        console.log(
          `🟦 [${r.id}] PYP MODE: Total text chunks created: ${chunks.length}`
        );

        chunks.forEach((chunk, index) => {
          const header = `===== PYP RESOURCE: ${
            r.title || r.id
          } (CHUNK ${index + 1}/${chunks.length}) =====\n`;
          inlineTexts.push("\n\n" + header + chunk);
        });

        console.log(
          `✅ [${r.id}] PYP MODE: All chunks sent INLINE. No files uploaded.\n`
        );
        continue;
      }

      // ============================================
      // 🌳 BRANCH B: CHAPTER TREE MODE (files-only)
      // purpose = "interactive_chapter_tree"
      // ============================================
      if (isChapterTreeMode) {
        console.log(
          "🌳 CHAPTER TREE MODE ACTIVE: files-only, no summary, no inline text."
        );

        if (!textSource && !r.file_path) {
          console.log(
            `⛔ [${r.id}] CHAPTER TREE: No text and no file_path — skipped.`
          );
          continue;
        }

        // Prefer extracted_text → chunk → upload each chunk as separate file
        if (textSource) {
          const chunks = chunkText(textSource);
          console.log(
            `🌳 [${r.id}] CHAPTER TREE: Total text chunks created: ${chunks.length}`
          );

          for (let i = 0; i < chunks.length; i++) {
            const fileId = await uploadTextChunkAsFile(
              chunks[i],
              r.id,
              i + 1
            );
            if (fileId) {
              fileIds.push(fileId);
              console.log(
                `   ▸ [${r.id}] CHAPTER TREE: Uploaded CHUNK ${
                  i + 1
                }/${chunks.length} → File ID: ${fileId}`
              );
            }
          }

          console.log(
            `✅ [${r.id}] CHAPTER TREE: All chunks registered as files.\n`
          );
          continue;
        }

        // Fallback: use Supabase binary
        if (!textSource && r.file_path) {
          console.log(
            "🌳 CHAPTER TREE: No extracted_text, using Supabase binary file."
          );
          const uploadedId = await uploadSupabaseFile(r.file_path, r.id);
          if (uploadedId) fileIds.push(uploadedId);
          console.log(
            `✅ [${r.id}] CHAPTER TREE: Supabase file uploaded as file_search file.\n`
          );
        }
        continue;
      }

      // ============================================
      // 🎓 BRANCH C: NORMAL MODE (ALL OTHER PURPOSES)
      // Smart Summary + Inline + File Uploads
      // ============================================

      // STEP A: Prefer text (extracted_text OR transcript_text)
      if (textSource) {
        console.log(
          "🟦 DECISION: Using textSource (extracted_text OR transcript_text)."
        );

        // 🔹 Smart summary for this resource
        const summaryBlock = await buildSmartSummaryBlock(r, textSource);

        const chunks = chunkText(textSource);
        console.log(`🟦 [${r.id}] Total chunks created: ${chunks.length}`);

        if (chunks.length > 0) {
          const firstChunkHeader = `===== RAW RESOURCE: ${
            r.title || r.id
          } (CHUNK 1/${chunks.length}) =====\n`;

          const firstChunkBody = chunks[0];

          const firstPayload =
            (summaryBlock ? summaryBlock + "\n\n" : "") +
            firstChunkHeader +
            firstChunkBody;

          inlineTexts.push("\n\n" + firstPayload);
          console.log(
            `🟦 [${r.id}] CHUNK 1 (with summary: ${
              !!summaryBlock
            }) sent INLINE to OpenAI.`
          );
        }

        // Remaining chunks uploaded as files
        for (let i = 1; i < chunks.length; i++) {
          console.log(
            `🟦 [${r.id}] Uploading CHUNK ${i + 1}/${chunks.length}...`
          );
          try {
            const uploadedId = await uploadTextChunkAsFile(
              chunks[i],
              r.id,
              i + 1
            );
            if (uploadedId) {
              fileIds.push(uploadedId);
              console.log(
                `🟦 [${r.id}] CHUNK ${i + 1} registered as file for file_search.`
              );
            }
          } catch (err) {
            console.error(
              `❌ [${r.id}] FAILED to upload CHUNK ${i + 1} as file:`,
              err
            );
          }
        }

        console.log(`✅ [${r.id}] Processed via textSource + summary.\n`);
        continue;
      }

      // STEP B: Fallback to Supabase file (normal mode only)
      if (r.file_path) {
        console.log(
          "🟧 DECISION: No usable text. Using Supabase file for this resource."
        );
        const uploadedId = await uploadSupabaseFile(r.file_path, r.id);
        if (uploadedId) {
          fileIds.push(uploadedId);
          console.log(
            `🟧 [${r.id}] Uploaded Supabase file → OpenAI File ID: ${uploadedId}`
          );
        } else {
          console.error(
            `❌ [${r.id}] Supabase file upload FAILED. No usable content.`
          );
        }

        console.log(`✅ [${r.id}] Completed FILE fallback.\n`);
        continue;
      }

      // ⛔ No content at all
      console.log(
        `⛔ [${r.id}] NO extracted_text, NO transcript_text, NO file_path — resource skipped.`
      );
    }

    console.log("\n📤 FINAL FILE IDS SENT TO OPENAI:", fileIds);
    console.log("📝 INLINE TEXT TOTAL LENGTH:", inlineTexts.join("\n").length);
    console.log("==================================================\n");

    // ======================================================
    // 2️⃣ CREATE THREAD
    // ======================================================
    console.log("\n🧵 Creating OpenAI thread...");
    const thread = await openai.beta.threads.create();
    // ------------------------------------------------------
// 🚨 OPTION D: FORCE file_search USAGE FOR CHAPTER TREE
// ------------------------------------------------------
if (purpose === "interactive_chapter_tree") {
  console.log("🔧 Inserting system pre-message to enforce file_search...");

  await openai.beta.threads.messages.create(thread.id, {
    role: "assistant",
    content: `
You MUST call file_search before answering.
You MUST use results from ALL matching file_search blocks.
If file_search is not called, DO NOT answer.
Always reconstruct the entire ICAI chapter using all PDF chunks.
`.trim(),
  });

  console.log("✅ System enforcement message added.");
}

    console.log("🧵 Thread ID:", thread.id);

    // ======================================================
    // 3️⃣ ADD USER MESSAGES (prompt + inline text + batched attachments)
//      Format A: multiple user messages, up to 10 attachments per message
    // ======================================================
    const userContent =
      prompt +
      (inlineTexts.length
        ? "\n\n===== INLINE EXTRACTED TEXT RESOURCES =====\n" +
          inlineTexts.join("\n\n")
        : "");

    console.log("💬 Preparing messages for thread…");
    console.log("     ▸ Prompt length:", prompt.length);
    console.log("     ▸ Inline text length:", inlineTexts.join("\n").length);
    console.log("     ▸ Total file IDs:", fileIds.length);

    const MAX_ATTACH = 10;
    const messagesToSend: any[] = [];

    if (fileIds.length === 0) {
      // No files → single message with prompt + inline text
      messagesToSend.push({
        role: "user",
        content: userContent,
      });
    } else {
      let batchIndex = 0;
      for (let i = 0; i < fileIds.length; i += MAX_ATTACH) {
        const batch = fileIds.slice(i, i + MAX_ATTACH);
        const isFirstBatch = batchIndex === 0;

        messagesToSend.push({
          role: "user",
          content: isFirstBatch
            ? userContent
            : `Additional files batch ${batchIndex + 1} for the same request.`,
          attachments: batch.map((fid) => ({
            file_id: fid,
            tools: [{ type: "file_search" }],
          })),
        });

        batchIndex++;
      }
    }

    console.log(
      `📎 Total messages to send (with attachments): ${messagesToSend.length}`
    );

    for (const msg of messagesToSend) {
      await openai.beta.threads.messages.create(thread.id, msg);
    }

    console.log("💬 All messages added successfully.");

    // ======================================================
    // 4️⃣ RUN ASSISTANT
    // ======================================================
    console.log("🏃 Starting assistant run…");

    const run = await openai.beta.threads.runs.create(thread.id, {
      assistant_id: process.env.ASSISTANT_ID!,
      // metadata: { purpose, chapter_id }
    });

    console.log("🏃 Run ID:", run.id);

    let updatedRun = run;
    while (
      updatedRun.status === "queued" ||
      updatedRun.status === "in_progress"
    ) {
      console.log("⏳ Run Status:", updatedRun.status);
      await new Promise((res) => setTimeout(res, 1500));
      updatedRun = await openai.beta.threads.runs.retrieve(run.id, {
        thread_id: thread.id,
      });
    }

    console.log("✅ FINAL RUN STATUS:", updatedRun.status);

    if (updatedRun.status !== "completed") {
      console.error("❌ RUN FAILED:", updatedRun);
      return NextResponse.json(
        { error: "Run failed", details: updatedRun },
        { status: 500 }
      );
    }

    // ======================================================
    // 5️⃣ FETCH FINAL ANSWER
    // ======================================================
    console.log("📥 Fetching final messages…");

    const messages = await openai.beta.threads.messages.list(thread.id);
    const last = messages.data?.[0];

    if (!last) {
      console.log("⚠️ No response from assistant.");
      return NextResponse.json({
        result: "⚠️ No output returned.",
        thread_id: thread.id,
      });
    }

    let answer = "";
    for (const block of last.content) {
      if (block.type === "text") {
        answer += block.text.value;
      }
    }

    console.log("📄 OUTPUT RECEIVED. Length:", answer.length);

    // ======================================================
    // 6️⃣ COST LOGGING (token usage + estimated cost)
    // ======================================================
    const usage = (updatedRun as any).usage || null;

    console.log("\n===============================");
    console.log("💰 COST REPORT (Approximate)");
    console.log("===============================");

    if (usage) {
      const inputTokens = usage.input_tokens || 0;
      const outputTokens = usage.output_tokens || 0;
      const totalTokens = usage.total_tokens || inputTokens + outputTokens;

      console.log("🔹 Input tokens:", inputTokens);
      console.log("🔹 Output tokens:", outputTokens);
      console.log("🔹 Total tokens:", totalTokens);

      const INPUT_RATE_PER_1K = 0.0005;
      const OUTPUT_RATE_PER_1K = 0.0015;

      const costUSD =
        (inputTokens / 1000) * INPUT_RATE_PER_1K +
        (outputTokens / 1000) * OUTPUT_RATE_PER_1K;

      console.log(`💵 Estimated Cost (USD): $${costUSD.toFixed(4)}`);
      console.log(
        `💵 Estimated Cost (INR @₹83): ₹${(costUSD * 83).toFixed(2)}`
      );
    } else {
      console.log("⚠️ No usage info returned by OpenAI for this run.");
    }

    console.log("===============================");
    console.log(
      "⏱ TOTAL TIME:",
      ((Date.now() - start) / 1000).toFixed(1),
      "sec"
    );
    console.log("===============================\n");

    // ======================================================
    // 7️⃣ OPTIONAL: SAVE OUTPUT FOR PYP RECONSTRUCT
    // ======================================================
    try {
      if (purpose === "pyp_reconstruct" && pyp_id) {
        console.log("🧩 purpose = pyp_reconstruct → saving to pyp_ai_outputs…");

        const { error: saveErr } = await supabase
          .from("pyp_ai_outputs")
          .insert({
            pyp_id,
            output_type: "pyp_reconstruct",
            output_content: answer,
          });

        if (saveErr) {
          console.error("❌ Failed to save reconstructed output:", saveErr);
        } else {
          console.log("✅ Reconstruction saved to pyp_ai_outputs");
        }
      }
    } catch (saveError) {
      console.error("❌ SAVE PYP OUTPUT ERROR:", saveError);
    }

    // ======================================================
    // 8️⃣ RETURN RESPONSE (JSON OR STREAM)
    // ======================================================
    if (!streamResponse) {
      return NextResponse.json({
        result: answer,
        thread_id: thread.id,
        usage,
      });
    }

    console.log("📡 Streaming response to client (server-side streaming)...");

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      start(controller) {
        const chunkSize = 1024;
        let position = 0;

        function push() {
          if (position >= answer.length) {
            controller.close();
            return;
          }

          const chunk = answer.slice(position, position + chunkSize);
          controller.enqueue(encoder.encode(chunk));
          position += chunkSize;
          setTimeout(push, 0);
        }

        push();
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err: any) {
    console.error(
      "💥 SERVER ERROR in /api/ai/run (V4 + Smart Summary + PYP + Chapter Tree)",
      err
    );
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
