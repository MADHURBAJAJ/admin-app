// src/lib/chunkText.ts

// Basic sentence-based chunking with overlap
export function chunkText(
  text: string,
  options?: {
    maxChars?: number;
    overlapRatio?: number; // 0–0.5
  }
) {
  const maxChars = options?.maxChars ?? 1200;
  const overlapRatio = options?.overlapRatio ?? 0.1;

  const sentences = text
    .split(/(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: { text: string; startSentenceIndex: number }[] = [];

  let currentChunk: string[] = [];
  let currentLength = 0;
  let chunkStartIndex = 0;

  sentences.forEach((sentence, idx) => {
    if (currentLength + sentence.length + 1 > maxChars && currentChunk.length) {
      chunks.push({
        text: currentChunk.join(" "),
        startSentenceIndex: chunkStartIndex,
      });

      const overlapCount = Math.max(
        1,
        Math.floor(currentChunk.length * overlapRatio)
      );
      const overlapSentences = currentChunk.slice(-overlapCount);

      currentChunk = [...overlapSentences];
      chunkStartIndex = idx - overlapSentences.length + 1;
      currentLength = currentChunk.join(" ").length;
    }

    currentChunk.push(sentence);
    currentLength += sentence.length + 1;
  });

  if (currentChunk.length) {
    chunks.push({
      text: currentChunk.join(" "),
      startSentenceIndex: chunkStartIndex,
    });
  }

  return chunks;
}
