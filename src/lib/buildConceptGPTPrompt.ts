// src/lib/buildConceptGPTPrompt.ts
import { getHierarchyByChapter } from "@/lib/getHierarchy";
import { getTreeNodeHierarchy } from "@/lib/getTreeNodeHierarchy";

export type ContentType =
  | "example"
  | "numerical"
  | "mcq"
  | "theory"
  | "note"
  | "pyq"
  | "rtp"
  | "mtp";

export type SourceMode = "fresh" | "siblings" | "chapter";

interface BuildPromptArgs {
  conceptId: string;
  chapterId: string;
  contentType: ContentType;
  generateAs: ContentType;
  count: number;
  difficulty: number; // 1 easy, 2 moderate, 3 hard
  sourceMode: SourceMode;
}

export async function buildConceptGPTPrompt({
  conceptId,
  chapterId,
  contentType,
  generateAs,
  count,
  difficulty,
  sourceMode,
}: BuildPromptArgs): Promise<string | null> {
  const [hierarchy, tree] = await Promise.all([
    getHierarchyByChapter(chapterId),
    getTreeNodeHierarchy(conceptId),
  ]);

  if (!hierarchy || !tree || !tree.concept) {
    console.error("❌ Missing hierarchy or tree for GPT prompt.");
    return null;
  }

  const difficultyLabel =
    difficulty === 1 ? "Easy" : difficulty === 3 ? "Hard" : "Moderate";

  const contextJson = {
    academic_hierarchy: hierarchy,
    tree_hierarchy: tree,
    content_type: contentType,
    generate_as: generateAs,
    count,
    difficulty: {
      level: difficulty,
      label: difficultyLabel,
    },
    source_mode: sourceMode,
  };

  // ✅ Hybrid: JSON + Instructions
  const prompt = `
You are an expert CA faculty AI. Generate exam-oriented content
following ICAI style, formatting, and depth.

Below is the complete structured context in JSON format.
Use this STRICTLY to understand the educational context.

${JSON.stringify(contextJson, null, 2)}

Now, using the above context, generate **${count}** item(s) of type "${generateAs}".

GENERAL RULES FOR ALL CONTENT:
- Always stay strictly within the given concept and hierarchy.
- Use simple, clear language but ICAI-level rigor.
- Use full concept summary (don't contradict it).
- Respect the difficulty level: ${difficultyLabel}.
- Output MUST be **valid JSON** with a top-level "items" array.

Output format (top-level):

{
  "items": [ /* one or more items, depending on "count" */ ]
}

Each item must follow the rules for its type:

1) For "example":
{
  "content_type": "example",
  "question": "Short description of example or scenario.",
  "full_solution": "### Explanation\\n... ICAI-style explanation in Markdown ..."
}

2) For "numerical":
{
  "content_type": "numerical",
  "question": "A fully specified numerical problem.",
  "final_answer": "₹ 12,500",
  "solution_steps": [
    "Step 1 — ...",
    "Step 2 — ...",
    "Step 3 — ..."
  ],
  "full_solution": "### Working Note 1 — ...\\n...\\n### Final Answer\\n₹ 12,500"
}

3) For "mcq":
{
  "content_type": "mcq",
  "question": "What is FIFO?",
  "options": [
    "A. Oldest stock issued first",
    "B. Newest stock issued first",
    "C. Weighted average",
    "D. LIFO"
  ],
  "correct_answer": "A",
  "full_solution": "### Explanation\\n... Markdown explanation of why A is correct ..."
}

4) For "theory":
{
  "content_type": "theory",
  "question": "Explain FIFO method of inventory valuation.",
  "full_solution": "### Answer\\nICAI-style explanatory answer in Markdown..."
}

5) For "note":
{
  "content_type": "note",
  "question": "Short heading of the note.",
  "full_solution": "- Bullet point 1\\n- Bullet point 2"
}

6) For "pyq", "rtp", "mtp":
- Use the same structure as "numerical" or "theory" depending on what is more natural.
- Also include a field "source_label": "PYQ", "RTP" or "MTP".

IMPORTANT:
- Do NOT include any extra keys outside what is needed.
- Do NOT wrap JSON in backticks or any explanation.
- Return ONLY a single JSON object with the "items" array, nothing else.

`;

  return prompt;
}
