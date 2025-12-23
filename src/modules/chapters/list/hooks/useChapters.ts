"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

export function useChapters() {
  const searchParams = useSearchParams();

  /* --------------------------
      SAFE PARAM READER
  ---------------------------*/
  const safe = (v: string | null) =>
  v && v !== "undefined" && v !== "null" ? v : null;


  const courseId = safe(searchParams.get("course_id"));
  const levelId = safe(searchParams.get("level_id"));
  const groupId = safe(searchParams.get("group_id"));
  const paperId = safe(searchParams.get("paper_id"));
  const subjectId = safe(
    searchParams.get("subject_id") ?? searchParams.get("subjectId")
  );

  /* --------------------------
      DETERMINE MODE
  ---------------------------*/
  const mode: "subject" | "paper" | null = subjectId
    ? "subject"
    : paperId
    ? "paper"
    : null;

  /* --------------------------
      LOCAL STATES
  ---------------------------*/
  const [parentName, setParentName] = useState<string>("");
  const [chapters, setChapters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  /* --------------------------
      FETCH SUBJECT NAME OR PAPER NAME
  ---------------------------*/
  const fetchParentName = async () => {
  if (mode === "subject" && subjectId) {
    const { data } = await supabase
      .from("subjects")
      .select("subject_name")
      .eq("id", subjectId)
      .single();

    if (data) setParentName(data.subject_name);
  }

  if (mode === "paper" && paperId) {
    const { data } = await supabase
      .from("papers")
      .select("paper_title")
      .eq("id", paperId)
      .single();

    if (data) setParentName(data.paper_title);
  }
};


  /* --------------------------
      FETCH CHAPTERS
  ---------------------------*/
  const fetchChapters = async () => {
  if (!mode) return;

  const filterValue = mode === "subject" ? subjectId : paperId;
  if (!filterValue) return; // 🔒 HARD STOP

  setLoading(true);

  const filterField = mode === "subject" ? "subject_id" : "paper_id";

  const { data, error } = await supabase
    .from("chapters")
    .select("*")
    .eq(filterField, filterValue)
    .order("chapter_number", { ascending: true });

  if (error) console.error("Error fetching chapters:", error);
  else setChapters(data || []);

  setLoading(false);
};


  /* --------------------------
      INITIAL + PARAM CHANGE LOAD
  ---------------------------*/
  useEffect(() => {
    fetchParentName();
    fetchChapters();
  }, [subjectId, paperId]);

  /* --------------------------
      RETURN EVERYTHING
  ---------------------------*/
  return {
    mode,
    courseId,
    levelId,
    groupId,
    paperId,
    subjectId,

    parentName,
    chapters,
    loading,

    refresh: fetchChapters,
  };
}
