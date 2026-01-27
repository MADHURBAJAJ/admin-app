"use client";

import { useEffect, useMemo, useState } from "react";
import ChapterHeatmap from "@/components/analytics/ChapterHeatmap";
import TopicFrequencyTable from "@/components/analytics/TopicFrequencyTable";
import { Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";

interface AnalyticsRow {
  chapter_name: string;
  topic_name: string | null;
  subtopic_name: string | null;
  concept_name: string;
  question_no: string | number | null;
  marks: number | null;
  attempt: string | null;
}

export default function HeatmapPage() {
  const params = useSearchParams();
  const subjectId = params.get("subject_id");
  const paperId = params.get("paper_id");

  const [loading, setLoading] = useState<boolean>(false);
  const [rows, setRows] = useState<AnalyticsRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/analytics/fetch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subjectId, paperId }),
        });
        const json = await res.json();
        if (!json?.success) {
          setError(json?.error || "Failed to load analytics.");
          setRows([]);
        } else {
          setRows(Array.isArray(json?.data) ? json.data : []);
        }
      } catch (e: any) {
        setError(e?.message || "Network error");
        setRows([]);
      }
      setLoading(false);
    };
    load();
  }, [subjectId, paperId]);

  // Chapter-level stats
  const chapterStats = useMemo(() => {
    const byChapter: Record<string, { q: number; topics: Set<string>; marks: number }> = {};
    rows.forEach((r) => {
      const ch = (r.chapter_name || "").trim();
      if (!ch) return;
      if (!byChapter[ch]) byChapter[ch] = { q: 0, topics: new Set(), marks: 0 };
      byChapter[ch].q += 1;
      if (r.topic_name) byChapter[ch].topics.add(String(r.topic_name));
      if (typeof r.marks === "number") byChapter[ch].marks += r.marks;
    });
    const out = Object.entries(byChapter).map(([chapter, stats]) => {
      const avg = stats.q > 0 ? stats.marks / stats.q : 0;
      return {
        chapter,
        questionCount: stats.q,
        topicCount: stats.topics.size,
        averageMarks: avg,
      };
    });
    // Sort by questionCount desc
    return out.sort((a, b) => b.questionCount - a.questionCount);
  }, [rows]);

  // Topic frequency within selected chapter
  const topicStats = useMemo(() => {
    if (!selectedChapter) return [] as { chapter: string; topic: string }[];
    const list = rows.filter((r) => (r.chapter_name || "").trim() === selectedChapter);
    return list
      .filter((r) => r.topic_name)
      .map((r) => ({ chapter: selectedChapter, topic: String(r.topic_name) }));
  }, [rows, selectedChapter]);

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Analytics • Heat Map</h2>
        <div className="text-xs text-gray-600">
          Scope: {subjectId ? `subject=${subjectId}` : "(no subject)"} {paperId ? `• paper=${paperId}` : ""}
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-gray-600 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</div>
      ) : error ? (
        <div className="text-sm text-red-600">{error}</div>
      ) : (
        <>
          <div className="space-y-2">
            <div className="text-xs text-gray-700">Chapters (heat by questions; Avg marks shown)</div>
            <ChapterHeatmap chapters={chapterStats} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="text-xs text-gray-700">Topic Frequency</div>
              <select
                className="border rounded px-2 py-1 text-xs"
                value={selectedChapter || ""}
                onChange={(e) => setSelectedChapter(e.target.value || null)}
              >
                <option value="">Select chapter…</option>
                {chapterStats.map((c) => (
                  <option key={c.chapter} value={c.chapter}>{c.chapter}</option>
                ))}
              </select>
            </div>
            {selectedChapter ? (
              <TopicFrequencyTable
                stats={topicStats}
                onSelectTopicAction={(topic) => {
                  // Future: navigate to concept-level heat or open panel
                  console.log("selected topic", topic);
                }}
              />
            ) : (
              <div className="text-xs text-gray-500">Select a chapter to view topic frequencies.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
