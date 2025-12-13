export function normalizeExtractedText_base(raw: string): string {
  if (!raw) return "";

  let t = raw;

  /* -------------------------
     Remove Document AI markers
  ------------------------- */
  t = t.replace(/--- PAGE BREAK ---/g, "\n\n");

  /* -------------------------
     Fix hyphenated line breaks
     finan-
     cial → financial
  ------------------------- */
  t = t.replace(/-\n(?=[A-Za-z])/g, "");

  /* -------------------------
     Fix missing spaces
     "textAtextB" → "textA textB"
  ------------------------- */
  t = t.replace(/([a-z])([A-Z])/g, "$1 $2");

  /* -------------------------
     Normalize newline patterns
  ------------------------- */
  t = t.replace(/\r/g, "");
  t = t.replace(/\n{3,}/g, "\n\n");

  /* -------------------------
     Remove trailing spaces
  ------------------------- */
  t = t.replace(/[ \t]+\n/g, "\n");

  /* -------------------------
     Remove page numbers like:
     "Page 12", "12", "- 12 -"
  ------------------------- */
  t = t.replace(/(?:^|\n)(?:Page\s*)?\d+\s*(?=\n)/gi, "\n");

  return t.trim();
}
