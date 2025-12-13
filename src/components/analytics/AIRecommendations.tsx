"use client";

import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";

type Props = {
  stats: any[];
};

export default function AIRecommendations({ stats }: Props) {
  const [loading, setLoading] = useState(false);
  const [aiText, setAiText] = useState("");

  const generateAI = async () => {
    setLoading(true);

    const summary = stats.map((s) => ({
      chapter: s.chapter_name,
      question_count: s.stats.length,
      topics: Array.from(new Set(s.stats.flatMap((r: any) => r.topics))),
    }));

    const res = await fetch("/api/pyp/analytics/ai-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ summary }),
    });

    const json = await res.json();
    setAiText(json.text || "No output");
    setLoading(false);
  };

  return (
    <div>
      <button
        onClick={generateAI}
        disabled={loading}
        className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
        Generate AI Summary
      </button>

      {aiText && (
        <div className="mt-3 p-3 border rounded-md bg-muted/10 whitespace-pre-line text-sm">
          {aiText}
        </div>
      )}
    </div>
  );
}
