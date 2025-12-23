export function CHAPTER_TREE_OUTLINE_PROMPT(
  chapterName: string,
  chapterId: string
) {
  return `
You are an expert ICAI curriculum designer.

Using the attached material, generate ONLY the STRUCTURE of the chapter "${chapterName}".

Rules:
- Return ONLY Topic → Subtopic hierarchy
- Do NOT include concepts, definitions, examples, or numericals
- Do NOT invent topics not present in the text
- Cover the ENTIRE chapter
- Output MUST be pure JSON (no markdown)

Format:
[
  {
    "topic": "Topic Name",
    "subtopics": ["Subtopic 1", "Subtopic 2"]
  }
]
`.trim();
}
