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

  const courseName = hierarchy.course?.name || "the selected course";
  const levelName = hierarchy.level?.name || "the selected level";
  const subjectName = hierarchy.subject?.name || hierarchy.paper?.name || "the selected subject";
  const curriculumContext = [
    `Course/Curriculum: ${courseName}`,
    `Level/Grade: ${levelName}`,
    hierarchy.group?.name ? `Group/Stream: ${hierarchy.group.name}` : null,
    hierarchy.paper?.name ? `Paper/Subject Area: ${hierarchy.paper.name}` : null,
    hierarchy.subject?.name ? `Subject: ${hierarchy.subject.name}` : null,
    hierarchy.chapter?.name ? `Chapter: ${hierarchy.chapter.name}` : null,
  ].filter(Boolean).join("\n");

  // ✅ Hybrid: JSON + Instructions
  const prompt = `
You are an expert educator and assessment designer for the curriculum below.
Generate content appropriate to its syllabus, learner age, terminology, notation,
difficulty, and examination style. Do not assume CA or ICAI context unless the
course name explicitly indicates it.

${curriculumContext}

Below is the complete structured context in JSON format.
Use this STRICTLY to understand the educational context.

${JSON.stringify(contextJson, null, 2)}

Now, using the above context, generate **${count}** item(s) of type "${generateAs}".

GENERAL RULES FOR ALL CONTENT:
- Always stay strictly within the given concept and hierarchy.
- Match language, rigor, notation, units, and examples to ${courseName}, ${levelName}, and ${subjectName}.
- For school courses, use age-appropriate teaching and the applicable board style.
- For professional courses, use the relevant institute's professional and examination conventions.
- Never introduce another course, board, institute, subject, or grade that is absent from the supplied hierarchy.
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
  "full_solution": "### Explanation\\n... curriculum-appropriate explanation in Markdown ..."
}

2) For "numerical":
{
  "content_type": "numerical",
  "question": "A fully specified numerical problem.",
  "final_answer": "Use the unit appropriate to the generated problem",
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
  "question": "A curriculum-appropriate question about the selected concept",
  "options": [
    "A. Option one",
    "B. Option two",
    "C. Option three",
    "D. Option four"
  ],
  "correct_answer": "A",
  "full_solution": "### Explanation\\n... Markdown explanation of why A is correct ..."
}

4) For "theory":
{
  "content_type": "theory",
  "question": "A theory question appropriate to the selected concept and curriculum.",
  "full_solution": "### Answer\\nCurriculum-appropriate explanatory answer in Markdown..."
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
