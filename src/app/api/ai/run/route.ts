import { NextResponse } from "next/server";
import OpenAI from "openai";
import { createClient } from "@supabase/supabase-js";
import crypto from "crypto";

export const runtime = "nodejs";

/* ----------------------------------------------------
   SUPABASE
---------------------------------------------------- */
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/* ----------------------------------------------------
   OPENAI CLIENT
---------------------------------------------------- */
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

/* ----------------------------------------------------
   MODELS & LIMITS
---------------------------------------------------- */
const VALID_MODELS = new Set([
  "gpt-4o",
  "gpt-4o-mini",
  "gpt-4o-reasoning",
  "gpt-4.1",
  "gpt-4.1-mini",
  "o3-mini",
  "o1-mini",
]);

// main “generation” model (per-chunk)
const DEFAULT_CHUNK_MODEL = "gpt-4o-mini";
// final merge model – can be same or slightly stronger
const DEFAULT_MERGE_MODEL = "gpt-4o-mini";

// rough word-based “budget”
const BASE_CHUNK_WORDS = 350;           // target size of each chunk
const MAX_GENERATION_CHUNKS = 24;       // above this, we pre-summarise
const SUPER_COMPRESSION_WORD_LIMIT = 25000; // if raw text > this, run super compression

function safeModel(model: any, fallback: string): string {
  if (typeof model === "string" && VALID_MODELS.has(model)) {
    return model;
  }
  console.log("⚠️ Invalid model found in DB:", model, " -> Using fallback", fallback);
  return fallback;
}

/* ----------------------------------------------------
   HELPERS: HASHING & CHUNKING
---------------------------------------------------- */
function hashText(text: string) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function chunkText(text: string, maxWords = BASE_CHUNK_WORDS): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  for (let i = 0; i < words.length; i += maxWords) {
    chunks.push(words.slice(i, i + maxWords).join(" "));
  }
  return chunks;
}

/* ----------------------------------------------------
   RUN 1 CHUNK (generic)
---------------------------------------------------- */
async function runChunk(prompt: string, model: string) {
  const completion = await openai.responses.create({
    model,
    input: [
      {
        role: "user",
        content: [{ type: "input_text", text: prompt }],
      },
    ],
  });

  return completion.output_text;
}

/* ----------------------------------------------------
   SUMMARISE TEXT FOR DOWNSTREAM USE (WITH CACHE)
---------------------------------------------------- */
async function summariseForPipeline(opts: {
  text: string;
  template: any;
  hierarchy: any;
  resourceSummary: string;
  model: string;
  chunkIndex: number;
  totalChunks: number;
}) {
  const { text, template, hierarchy, resourceSummary, model, chunkIndex, totalChunks } =
    opts;

  const chunkHash = hashText(text);

  // 1) Try cache
  try {
    const { data: cached, error: cacheErr } = await supabase
      .from("ai_chunk_cache")
      .select("summary")
      .eq("chunk_hash", chunkHash)
      .single();

    if (!cacheErr && cached?.summary) {
      console.log(`⚡ Summary cache hit for chunk ${chunkIndex + 1}/${totalChunks}`);
      return cached.summary as string;
    }
  } catch (e) {
    console.warn("⚠️ Summary cache lookup failed (safe to ignore):", e);
  }

  // 2) Call AI if not cached
  const prompt = `
You are preprocessing a large chapter document for downstream AI generation.

Goal:
- Summarise this chunk into a compact, information-dense version.
- Preserve ALL important concepts, definitions, formulas, examples and exam-relevant points.
- Remove fluff, repeated sentences, OCR noise, page headers, etc.
- Keep the structure logical and ready to merge with other summaries.

=== CONTEXT ===
System intent:
${template.system_prompt}

User intent:
${template.user_prompt}

=== HIERARCHY CONTEXT (JSON) ===
${JSON.stringify(hierarchy, null, 2)}

=== RESOURCE TITLES ===
${resourceSummary}

=== CHUNK TO SUMMARISE (${chunkIndex + 1}/${totalChunks}) ===
${text}

IMPORTANT:
- Output should be plain text (no markdown, no JSON).
- Focus on compressing while preserving meaning.
`;

  const summary = await runChunk(prompt, model);

  // 3) Store in cache (best-effort)
  try {
    await supabase
      .from("ai_chunk_cache")
      .upsert({ chunk_hash: chunkHash, summary });
  } catch (e) {
    console.warn("⚠️ Failed to upsert summary cache (safe to ignore):", e);
  }

  return summary;
}

/* ----------------------------------------------------
   MERGE CHUNKS TO FINAL ANSWER
---------------------------------------------------- */
async function mergeOutputs(outputs: string[], template: any, model: string) {
  const mergePrompt = `
You will receive multiple partial outputs generated from different chunks of a large chapter.

Goal:
- Merge and combine them into ONE final, coherent response.
- Follow the format and structure implied by the following user_prompt.
- Remove duplicates, fix ordering, and ensure the final output reads like one continuous, well-written response.

=== FORMAT / INSTRUCTIONS (user_prompt) ===
${template.user_prompt}

=== PARTIAL OUTPUTS TO MERGE ===
${outputs.map((o, i) => `PART ${i + 1}:\n${o}`).join("\n\n")}

IMPORTANT:
- Do NOT add any explanation outside the required format.
- Do NOT mention "parts" or "chunks".
- Just return the final merged output.
`;

  const completion = await openai.responses.create({
    model,
    input: [
      {
        role: "user",
        content: [{ type: "input_text", text: mergePrompt }],
      },
    ],
  });

  return completion.output_text;
}

/* ====================================================
   MAIN API
==================================================== */
export async function POST(req: Request) {
  try {
    console.log("🔥 /api/ai/run HIT");

    const body = await req.json();
    const { purpose, content_id, hierarchy, resources = [], prompt: _ignoredPrompt } =
      body;

    // 0️⃣ Purpose is required – rest is flexible
    if (!purpose) {
      return NextResponse.json(
        { error: "Missing field: purpose" },
        { status: 400 }
      );
    }

    /* ----------------------------------------------------
       1. Load Template
    ---------------------------------------------------- */
    const { data: template, error: templateErr } = await supabase
      .from("ai_prompt_templates")
      .select("*")
      .eq("purpose_key", purpose)
      .eq("is_active", true)
      .single();

    if (templateErr || !template) {
      console.error("❌ Template error:", templateErr);
      return NextResponse.json(
        { error: "Template not found" },
        { status: 400 }
      );
    }

    const chunkModel = safeModel(template.model, DEFAULT_CHUNK_MODEL);
    const mergeModel = safeModel(template.model, DEFAULT_MERGE_MODEL);

    console.log("🧠 Chunk model:", chunkModel);
    console.log("🧠 Merge model:", mergeModel);

    /* ----------------------------------------------------
       2. Load extracted_text IF content_id exists (PDF path)
    ---------------------------------------------------- */
    let extractedText = "";
    let mainTitle = "Root Content";

    if (content_id) {
      const { data: contentData, error: contentErr } = await supabase
        .from("contents")
        .select("extracted_text,title")
        .eq("id", content_id)
        .single();

      if (contentErr) {
        console.warn("⚠️ Error loading main content:", contentErr.message);
      }

      extractedText = contentData?.extracted_text || "";
      mainTitle = contentData?.title || "Root Content";

      if (!extractedText) {
        console.log("⚠️ No extracted_text for main content_id – relying on resources only.");
      }
    }

    /* ----------------------------------------------------
       3. Merge ALL Text (PDF + transcripts + AI text)
    ---------------------------------------------------- */
    let combinedText = "";

    if (extractedText.trim()) {
      combinedText += extractedText.trim() + "\n\n";
    }

    for (const r of resources) {
      const extra =
        r.extracted_text ||
        r.transcript ||
        r.ai_text ||
        r.content ||
        r.description ||
        "";
      if (extra && typeof extra === "string") {
        combinedText += extra.trim() + "\n\n";
      }
    }

    if (!combinedText.trim()) {
      return NextResponse.json(
        { error: "No usable text found in PDF or resources." },
        { status: 400 }
      );
    }

    /* ----------------------------------------------------
       4. SUPER COMPRESSION STAGE (for huge docs)
    ---------------------------------------------------- */
    const rawWordCount = combinedText.split(/\s+/).length;
    console.log("📏 Raw document words:", rawWordCount);

    if (rawWordCount > SUPER_COMPRESSION_WORD_LIMIT) {
      console.log("⚠️ Document is huge → running super compression stage…");

      const superPrompt = `
You will receive a very large chapter extracted from a PDF and related sources.

Your task:
- Compress the entire content aggressively into a clean, structured version.
- Preserve ALL concepts, definitions, formulas, examples, and exam-relevant points.
- Remove duplicates, OCR errors, page numbers, broken lines, and noise.
- The result should still be readable and logically structured.
- Target around 10k–15k words maximum.
- Do NOT add new content, only condense what is present.

=== CONTENT START (TRUNCATED IF TOO LONG) ===
${combinedText.slice(0, 180000)}
=== CONTENT END ===

OUTPUT:
A clean, reduced, structured chapter text. No disclaimers, no "summary" headings.
`;

      const compressed = await runChunk(superPrompt, chunkModel);

      console.log("📉 Super-compressed length (chars):", compressed.length);
      combinedText = compressed;
    }

    /* ----------------------------------------------------
       5. Initial chunking
    ---------------------------------------------------- */
    let chunks = chunkText(combinedText, BASE_CHUNK_WORDS);
    console.log("✂️ Initial chunks:", chunks.length);

    /* ----------------------------------------------------
       6. Build resource summary (titles only)
    ---------------------------------------------------- */
    const resourceSummary = [
      mainTitle,
      ...resources.map((r: any) => r.title || "Resource"),
    ]
      .map((t: string, i: number) => `RESOURCE ${i + 1}: ${t}`)
      .join("\n");

    /* ----------------------------------------------------
       7. If TOO MANY CHUNKS → summarise first (with caching)
    ---------------------------------------------------- */
    if (chunks.length > MAX_GENERATION_CHUNKS) {
      console.log(
        `⚠️ Too many chunks (${chunks.length}) – running pre-summarisation pipeline…`
      );

      const summaryOutputs: string[] = [];

      for (let i = 0; i < chunks.length; i++) {
        console.log(`🟡 Summarising chunk ${i + 1}/${chunks.length}`);
        const summary = await summariseForPipeline({
          text: chunks[i],
          template,
          hierarchy,
          resourceSummary,
          model: chunkModel,
          chunkIndex: i,
          totalChunks: chunks.length,
        });
        summaryOutputs.push(summary);
      }

      const summarisedText = summaryOutputs.join("\n\n");
      console.log("📉 Summarised text length (chars):", summarisedText.length);

      // Re-chunk the summarised corpus for final generation
      chunks = chunkText(summarisedText, BASE_CHUNK_WORDS);
      console.log("✂️ Chunks after summarisation:", chunks.length);
    }

    /* ----------------------------------------------------
       8. FINAL GENERATION – sequential over chunks
    ---------------------------------------------------- */
    const generatedChunks: string[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];

      const generationPrompt = `
${template.system_prompt}

${template.user_prompt}

=== HIERARCHY CONTEXT (JSON) ===
${JSON.stringify(hierarchy, null, 2)}

=== RESOURCE TITLES ===
${resourceSummary}

=== CONTENT TO PROCESS (CHUNK ${i + 1}/${chunks.length}) ===
${chunk}

RULES:
- Use ONLY this chunk's content plus hierarchy/context.
- Never hallucinate beyond the given material.
- Follow the output format requested in the instructions.
- Do NOT mention chunks, splitting, or partial processing.
`;

      console.log(`🚀 Generating for chunk ${i + 1}/${chunks.length}`);
      const out = await runChunk(generationPrompt, chunkModel);
      generatedChunks.push(out);
    }

    /* ----------------------------------------------------
       9. MERGE all generated outputs
    ---------------------------------------------------- */
    let finalOutput: string;

    if (generatedChunks.length === 1) {
      finalOutput = generatedChunks[0];
    } else {
      console.log("🧩 Merging", generatedChunks.length, "generated chunks…");
      finalOutput = await mergeOutputs(generatedChunks, template, mergeModel);
    }

    return NextResponse.json({
      success: true,
      chunks: chunks.length,
      model_used: {
        chunk_model: chunkModel,
        merge_model: mergeModel,
      },
      output: finalOutput,
    });
  } catch (err: any) {
    console.error("❌ AI RUN ERROR:", err);

    if (err?.code === "rate_limit_exceeded" || err?.status === 429) {
      return NextResponse.json(
        {
          error:
            "Rate limit exceeded for the AI model. Please wait a few seconds and try again.",
          details: err?.error?.message || err.message,
        },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: err?.message || "AI failed" },
      { status: 500 }
    );
  }
}
