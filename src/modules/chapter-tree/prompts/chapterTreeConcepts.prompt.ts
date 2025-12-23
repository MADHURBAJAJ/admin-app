export function CHAPTER_TREE_CONCEPTS_PROMPT(
  chapterName: string,
  outlineJson: any,
  chunkIndex: number
) {
  return `
You are an expert ICAI examiner.

You are given:
1) A FIXED chapter outline (Topics & Subtopics)
2) ONE text chunk from the chapter (chunk index: ${chunkIndex})

Your task:
- Identify ALL CONCEPTS present in this chunk
- Map each concept to the MOST APPROPRIATE subtopic from the outline
- Do NOT invent new topics or subtopics
- Do NOT repeat concepts unnecessarily
- If a concept clearly belongs to multiple subtopics, choose the BEST one

IMPORTANT RULES:
- Output ONLY JSON
- Output ONLY concepts (no topics, no subtopics)
- Do NOT explain concepts
- Do NOT add examples

Chapter Outline (DO NOT MODIFY):
${JSON.stringify(outlineJson, null, 2)}

Expected Output Format:
[
  {
    "subtopic": "Exact Subtopic Name",
    "concepts": [
      "Concept 1",
      "Concept 2"
    ]
  }
]
`.trim();
}
