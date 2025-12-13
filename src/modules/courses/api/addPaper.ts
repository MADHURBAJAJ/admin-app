// src/modules/courses/api/addPaper.ts

import { supabase } from "@/lib/supabaseClient";

/**
 * combined example: "Paper 1 – Advanced Accounting" or "1 - Advanced Accounting"
 */
function parsePaperCombined(combined: string): { number: string | null; title: string } {
  if (!combined) {
    return { number: null, title: "" };
  }

  // split on first dash or en dash
  const parts = combined.split(/[-–]/, 2);
  if (parts.length === 1) {
    return { number: null, title: combined.trim() };
  }

  const left = parts[0].trim();
  const right = parts[1].trim();

  return {
    number: left || null,
    title: right || combined.trim(),
  };
}

export async function addPaper(
  levelId: string,
  groupId: string | null,
  combined: string
) {
  const parsed = parsePaperCombined(combined);

  const { data, error } = await supabase
    .from("papers")
    .insert({
      level_id: levelId,
      group_id: groupId,
      paper_number: parsed.number,
      paper_title: parsed.title,
    })
    .select("id, paper_number, paper_title")
    .single();

  if (error) {
    console.error("addPaper error:", error);
    throw error;
  }

  return {
    id: data.id,
    name: `${data.paper_number ?? ""} ${data.paper_title ?? ""}`.trim() || data.paper_title || "Untitled Paper",
  };
}
