export const CHAPTER_TREE_PROMPT = (chapterName: string, chapterId: string) => `
Your task is to generate the COMPLETE 3-level ICAI chapter tree.

CHAPTER: ${chapterName}
CHAPTER ID: ${chapterId}

Must use ALL PDF chunks via file_search.
Reconstruct full chapter from start to end.

OUTPUT JSON FORMAT:
[
  {
    "type": "topic",
    "title": "",
    "short_summary": "",
    "icai_refs": [],
    "definition": "",
    "formula": "",
    "formula_terms": "",
    "example": "",
    "has_table": false,
    "has_bullets": false,
    "difficulty": 1,
    "teaching_priority": 1,
    "question_types": [],
    "children": [
      {
        "type": "subtopic",
        "title": "",
        "children": [
          {
            "type": "concept",
            "title": "",
            "short_summary": "",
            "definition": "",
            "example": ""
          }
        ]
      }
    ]
  }
]

RULES:
- Use only content from file_search.
- No hallucination.
- Titles must be concise but ICAI-accurate.
- Every paragraph must be covered.
- Return PURE JSON (NO MARKDOWN).
`;
