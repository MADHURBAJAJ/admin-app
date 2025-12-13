import { normalizeExtractedText_base } from "./base";

export function normalizeExtractedText_icaiModule(raw: string): string {
  let t = normalizeExtractedText_base(raw);

  /* -------------------------
     Fix merged headings like:
     "1 IntroductionBasic Concepts"
  ------------------------- */
  t = t.replace(/(\d+\.\d*\s*[A-Za-z].*?)([A-Z][a-z]+)/g, "$1\n$2");

  /* -------------------------
     Standardize numbering:
     1  → 1.
     1.1 → 1.1
     1.1.1 → 1.1.1
  ------------------------- */
  t = t.replace(/(\n)(\d+)\s+(?=[A-Za-z])/g, "$1$2. ");

  /* -------------------------
     Add newline before headings:
     (Most ICAI headings are < 8 words, Title Case / UPPERCASE)
  ------------------------- */
  t = t.replace(
    /(?<=\n)([A-Z][A-Za-z ]{2,60})(?=\n)/g,
    "\n$1\n"
  );

  /* -------------------------
     Collapse repeated blank lines
  ------------------------- */
  t = t.replace(/\n{3,}/g, "\n\n");

  /* -------------------------
     Trim global
  ------------------------- */
  return t.trim();
}
