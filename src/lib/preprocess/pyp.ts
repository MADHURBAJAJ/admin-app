import { normalizeExtractedText_base } from "./base";

export function normalizeExtractedText_pyp(raw: string): string {
  let t = normalizeExtractedText_base(raw);

  /* -------------------------
     Normalize question numbering
     Q1, Q.1, Question 1 → Q1
  ------------------------- */
  t = t.replace(/\b(Q\.?\s*\d+|Question\s*\d+)/gi, (m) =>
    m.replace(/Question\s*/i, "Q").replace(/\./g, "")
  );

  /* -------------------------
     Ensure newline before a question
     Q1 → \nQ1
  ------------------------- */
  t = t.replace(/(Q\d+)/g, "\n$1");

  /* -------------------------
     Fix merged question text:
     "Q1Explain..." → "Q1\nExplain..."
  ------------------------- */
  t = t.replace(/(Q\d+)([A-Z][a-z])/g, "$1\n$2");

  /* -------------------------
     Normalize subparts:
     (a) → a)
     (i) → i)
  ------------------------- */
  t = t.replace(/\(([a-z0-9ivxlcdm]+)\)\s*/gi, "$1) ");

  /* -------------------------
     Add newline before subparts:
     a) …
  ------------------------- */
  t = t.replace(/([a-z]\))\s*(?=[A-Z])/gi, "\n$1 ");

  /* -------------------------
     Ensure blank line between Qs
  ------------------------- */
  t = t.replace(/\n{3,}/g, "\n\n");

  return t.trim();
}
