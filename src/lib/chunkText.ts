// /src/lib/chunkText.ts

export type ChunkTextOptions = {
  maxChars?: number;      // hard-ish upper bound per chunk
  overlapRatio?: number;  // 0–0.5 is sensible (e.g. 0.1 = 10% overlap)
  minChars?: number;      // soft minimum per chunk (optional)
};

export type TextChunk = {
  text: string;
  index: number;          // internal index – DB ignores this, uses its own chunk_index
};

/**
 * Heuristic: detect if a line is part of a markdown-style table:
 *   | col1 | col2 |
 *   |------|------|
 *   |  ... |  ... |
 */
function isTableLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (!trimmed.startsWith("|")) return false;
  return trimmed.includes("|");
}

/**
 * Split text into "units":
 *  - table blocks (consecutive table lines)
 *  - normal text blocks (everything else)
 * Also treats "--- PAGE BREAK ---" as just a blank line (we don't want it in RAG).
 */
function splitIntoUnits(text: string): { type: "table" | "text"; value: string }[] {
  const lines = text.split(/\r?\n/);
  const units: { type: "table" | "text"; value: string }[] = [];

  let currentType: "table" | "text" | null = null;
  let currentLines: string[] = [];

  const flush = () => {
    if (!currentLines.length) return;
    const type: "table" | "text" = currentType ?? "text";
    units.push({ type, value: currentLines.join("\n") });
    currentLines = [];
    currentType = null;
  };

  for (let rawLine of lines) {
    let line = rawLine;
    const trimmed = line.trim();

    // Treat explicit page break markers as empty/spacing
    if (trimmed === "--- PAGE BREAK ---") {
      line = ""; // becomes just a blank line in a text block
    }

    const table = isTableLine(line);

    if (table) {
      if (currentType !== "table") {
        flush();
        currentType = "table";
      }
      currentLines.push(line);
    } else {
      if (currentType !== "text") {
        flush();
        currentType = "text";
      }
      currentLines.push(line);
    }
  }

  flush();
  return units;
}

/**
 * V4.3 chunking engine
 * - Table-aware
 * - Paragraph-aware
 * - Overlap support
 */
export function chunkText(
  text: string,
  options: ChunkTextOptions = {}
): TextChunk[] {
  const maxChars = options.maxChars ?? 1200;
  const overlapRatio = options.overlapRatio ?? 0.1;
  const minChars = options.minChars ?? Math.floor(maxChars * 0.5);

  if (!text || !text.trim()) return [];

  const units = splitIntoUnits(text);

  const baseChunks: string[] = [];
  let currentChunk = "";

  const pushChunk = () => {
    const trimmed = currentChunk.trim();
    if (!trimmed) {
      currentChunk = "";
      return;
    }
    baseChunks.push(trimmed);
    currentChunk = "";
  };

  for (const unit of units) {
    if (unit.type === "text") {
      // Split text block into paragraphs (blank line = paragraph break)
      const paragraphs = unit.value.split(/\n{2,}/);

      for (const paraRaw of paragraphs) {
        const p = paraRaw.trim();
        if (!p) continue;

        const candidate = currentChunk ? currentChunk + "\n\n" + p : p;

        if (candidate.length <= maxChars) {
          // still fits nicely
          currentChunk = candidate;
        } else {
          // candidate would overflow maxChars
          if (currentChunk.length >= minChars) {
            // flush current chunk, start new with this paragraph
            pushChunk();
            if (p.length > maxChars) {
              // Paragraph itself is huge → hard-split into pieces
              for (let i = 0; i < p.length; i += maxChars) {
                const slice = p.slice(i, i + maxChars);
                baseChunks.push(slice);
              }
              currentChunk = "";
            } else {
              currentChunk = p;
            }
          } else {
            // current chunk too small, but paragraph is large
            if (p.length > maxChars) {
              // flush whatever is there, hard-split paragraph
              if (currentChunk.trim()) pushChunk();
              for (let i = 0; i < p.length; i += maxChars) {
                const slice = p.slice(i, i + maxChars);
                baseChunks.push(slice);
              }
              currentChunk = "";
            } else {
              // just flush current and start new with p
              if (currentChunk.trim()) pushChunk();
              currentChunk = p;
            }
          }
        }
      }
    } else if (unit.type === "table") {
      // Treat entire table block as atomic; never split in the middle if we can avoid it
      const t = unit.value.trim();
      if (!t) continue;

      // If table alone is bigger than maxChars, we *might* need to split,
      // but in CA content this is rare; we prefer to keep it whole.
      if (t.length > maxChars && currentChunk.trim()) {
        // flush current chunk so at least table is contiguous in next chunk
        pushChunk();
      }

      const candidate = currentChunk ? currentChunk + "\n\n" + t : t;

      if (candidate.length <= maxChars || !currentChunk) {
        currentChunk = candidate;
      } else {
        // current chunk already heavy; flush and keep table alone
        pushChunk();
        currentChunk = t;
      }
    }
  }

  if (currentChunk.trim()) {
    pushChunk();
  }

  // __________ APPLY OVERLAP __________
  const chunks: TextChunk[] = [];
  const overlapChars = Math.floor(maxChars * overlapRatio);

  baseChunks.forEach((chunkText, i) => {
    let finalText = chunkText;

    if (i > 0 && overlapChars > 0) {
      const prev = baseChunks[i - 1];
      const tail = prev.slice(Math.max(0, prev.length - overlapChars));
      finalText = (tail + "\n\n" + chunkText).trim();
    }

    chunks.push({
      text: finalText,
      index: i,
    });
  });

  return chunks;
}
