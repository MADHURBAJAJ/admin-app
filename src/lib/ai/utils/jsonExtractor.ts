export function extractJsonFromText(text: string): any {
  try {
    const cleaned = text
      .replace(/\u2013|\u2014/g, "-")
      .replace(/\u2018|\u2019/g, "'")
      .replace(/\u201C|\u201D/g, '"');

    const jsonFence = cleaned.match(/```json([\s\S]*?)```/i);
    if (jsonFence) return JSON.parse(jsonFence[1].trim());

    const anyFence = cleaned.match(/```([\s\S]*?)```/);
    if (anyFence) return JSON.parse(anyFence[1].trim());

    return JSON.parse(cleaned.trim());
  } catch (err) {
    console.error("❌ JSON parse error:", err);
    return null;
  }
}
