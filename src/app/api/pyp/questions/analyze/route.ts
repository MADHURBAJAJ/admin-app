import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import OpenAI from "openai";

import type {
  QuestionAnalysis,
  QuestionSubpart,
  PypQuestion,
} from "@/types/pyp";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY!,
});

type AnalyzeRequest = {
  question_id?: string;
  question_ids?: string[];
  force?: boolean;
};

type QuestionRecord = Pick<
  PypQuestion,
  | "id"
  | "question_number"
  | "question_text"
  | "core_requirement"
  | "instructions"
  | "subparts"
  | "ai_metadata"
> & { marks?: number | null };

type AnalysisMetadata = {
  analysis_status?: string;
  analysis_requested_at?: string;
  analysis_generated_at?: string;
  analysis_failed_at?: string;
  analysis_error?: string;
  analysis?: QuestionAnalysis;
  [key: string]: unknown;
};

type AnalysisResult = {
  question_id: string;
  status: "success" | "skipped" | "error";
  error?: string;
};

const DEFAULT_ANALYSIS: QuestionAnalysis = {
  topic: "",
  standard: "",
  question_type: "Theory",
  difficulty: "Medium",
  skills: [],
  action_verbs: [],
  expected_steps: [],
  summary: "",
  recommended_study_areas: [],
};

function normalizeInstructions(value: unknown): string {
  if (!value) return "";

  if (typeof value === "string") {
    return value.trim();
  }

  if (Array.isArray(value)) {
    return value
      .map((entry) =>
        typeof entry === "string" ? entry.trim() : JSON.stringify(entry)
      )
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>)
      .map((entry) =>
        typeof entry === "string" ? entry.trim() : JSON.stringify(entry)
      )
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  return "";
}

function formatSubparts(subparts?: QuestionSubpart[] | null) {
  if (!Array.isArray(subparts) || subparts.length === 0) {
    return "Subparts: None";
  }

  const rows = subparts.map((sp) => {
    const marks =
      sp.marks != null ? ` (${Number(sp.marks).toString()} marks)` : "";
    const label =
      typeof sp.label === "string" && sp.label.trim().length > 0
        ? sp.label.trim()
        : "-";
    const text = typeof sp.text === "string" ? sp.text.trim() : "";
    return `${label}) ${text}${marks}`;
  });

  return ["Subparts:", ...rows].join("\n");
}

function buildAnalysisPrompt(question: QuestionRecord) {
  const instructionBlock = normalizeInstructions(question.instructions);
  const subpartBlock = formatSubparts(question.subparts);

  return `
You are an ICAI Chartered Accountancy exam analyst. Review the fully parsed question and generate structured metadata that helps educators understand its intent.

Guidelines:
- Do NOT change the question wording.
- If information is missing, make a best-effort professional judgment.
- Keep topic/standard labels concise (e.g., "Financial Instruments", "Ind AS 38").
- Difficulty must be one of: "Low", "Medium", "High".
- question_type must be one of: "Theory", "Numerical", "Mixed".
- Return STRICT JSON only.

Question Number: ${question.question_number ?? "N/A"}
Marks: ${question.marks ?? "N/A"}

Question Text:
${question.question_text}

Core Requirement:
${question.core_requirement ?? "Not provided"}

Instructions / Shared Data:
${instructionBlock || "None"}

${subpartBlock}

JSON FORMAT:
{
  "topic": "",
  "standard": "",
  "question_type": "Theory | Numerical | Mixed",
  "difficulty": "Low | Medium | High",
  "skills": ["analysis", "judgment"],
  "action_verbs": ["compute", "discuss"],
  "expected_steps": ["Step 1", "Step 2"],
  "summary": "",
  "recommended_study_areas": ["Topic 1", "Topic 2"]
}
`;
}

async function fetchQuestion(id: string): Promise<QuestionRecord> {
  const { data, error } = await supabase
    .from("pyp_questions")
    .select(
      "id, question_number, question_text, core_requirement, instructions, subparts, ai_metadata, marks"
    )
    .eq("id", id)
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Question not found");
  }

  return {
    id: data.id,
    question_number: data.question_number,
    question_text: data.question_text,
    core_requirement: data.core_requirement,
    instructions: data.instructions,
    subparts: data.subparts,
    ai_metadata: (data.ai_metadata ?? null) as AnalysisMetadata | null,
    marks: data.marks,
  };
}

async function generateAnalysis(
  question: QuestionRecord
): Promise<QuestionAnalysis> {
  const prompt = buildAnalysisPrompt(question);

  const response = await client.responses.parse({
    model: "gpt-4.1-mini",
    input: prompt,
  });

  try {
    const parsed = JSON.parse(response.output_text);
    return { ...DEFAULT_ANALYSIS, ...parsed };
  } catch (err) {
    console.error("Failed to parse analysis response", err);
    throw new Error("Unable to parse AI analysis response");
  }
}

function mergeMetadata(
  current: AnalysisMetadata | null | undefined,
  patch: AnalysisMetadata
): AnalysisMetadata {
  if (current && typeof current === "object") {
    return { ...current, ...patch };
  }
  return { ...patch };
}

async function persistMetadata(
  questionId: string,
  metadata: AnalysisMetadata
) {
  const { error } = await supabase
    .from("pyp_questions")
    .update({ ai_metadata: metadata })
    .eq("id", questionId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function POST(req: Request) {
  try {
    const body: AnalyzeRequest = await req.json();
    const ids: string[] = Array.isArray(body.question_ids)
      ? body.question_ids.filter((id): id is string => typeof id === "string")
      : body.question_id
      ? [body.question_id]
      : [];

    if (ids.length === 0) {
      return NextResponse.json(
        { error: "Provide question_id or question_ids[]" },
        { status: 400 }
      );
    }

    const results: AnalysisResult[] = [];
    const force = Boolean(body.force);

    for (const questionId of ids) {
      try {
        const question = await fetchQuestion(questionId);
        let metadata: AnalysisMetadata =
          question.ai_metadata && typeof question.ai_metadata === "object"
            ? question.ai_metadata
            : {};

        const currentStatus =
          typeof metadata.analysis_status === "string"
            ? metadata.analysis_status
            : undefined;

        if (!force && currentStatus === "complete") {
          results.push({ question_id: questionId, status: "skipped" });
          continue;
        }

        const requestedAt =
          typeof metadata.analysis_requested_at === "string"
            ? metadata.analysis_requested_at
            : undefined;

        metadata = mergeMetadata(metadata, {
          analysis_status: "processing",
          analysis_requested_at: requestedAt ?? new Date().toISOString(),
        });
        await persistMetadata(questionId, metadata);

        const analysis = await generateAnalysis(question);

        metadata = mergeMetadata(metadata, {
          analysis_status: "complete",
          analysis,
          analysis_generated_at: new Date().toISOString(),
        });
        await persistMetadata(questionId, metadata);

        results.push({ question_id: questionId, status: "success" });
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Unexpected analysis error";
        console.error(`Analysis failed for ${questionId}:`, message);

        try {
          const question = await fetchQuestion(questionId);
          const metadata = mergeMetadata(question.ai_metadata, {
            analysis_status: "error",
            analysis_error: message,
            analysis_failed_at: new Date().toISOString(),
          });
          await persistMetadata(questionId, metadata);
        } catch (nestedErr) {
          console.error(
            "Failed to update metadata after analysis error",
            nestedErr
          );
        }

        results.push({ question_id: questionId, status: "error", error: message });
      }
    }

    return NextResponse.json({
      success: true,
      analyzed: results.filter((r) => r.status === "success").length,
      skipped: results.filter((r) => r.status === "skipped").length,
      errors: results.filter((r) => r.status === "error"),
      results,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected server error";
    console.error("Question analysis route error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
