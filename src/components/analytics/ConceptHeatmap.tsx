"use client";

import { cn } from "@/lib/utils";

export type ConceptStat = {
  concept: string;
  questionCount: number;
  averageMarks?: number;
  totalMarks?: number;
  frequency?: number;
  attempts: string[];
};

type Props = {
  concepts: ConceptStat[];
  heatMode?: 'averageMarks' | 'questionCount' | 'totalMarks' | 'frequency';
};

export default function ConceptHeatmap({ concepts, heatMode = 'averageMarks' }: Props) {
  if (!concepts || concepts.length === 0) {
    return <div className="text-xs text-muted-foreground">No concept data.</div>;
  }

  let max = 1;
  if (heatMode === 'averageMarks') {
    max = Math.max(...concepts.map((c) => c.averageMarks || 0)) || 1;
  } else if (heatMode === 'totalMarks') {
    max = Math.max(...concepts.map((c) => c.totalMarks || 0)) || 1;
  } else if (heatMode === 'frequency') {
    max = Math.max(...concepts.map((c) => c.frequency || 0)) || 1;
  } else {
    max = Math.max(...concepts.map((c) => c.questionCount || 0)) || 1;
  }

  const sortedConcepts = [...concepts].sort((a, b) => {
    let aVal = 0, bVal = 0;
    if (heatMode === 'averageMarks') {
      aVal = a.averageMarks || 0;
      bVal = b.averageMarks || 0;
    } else if (heatMode === 'totalMarks') {
      aVal = a.totalMarks || 0;
      bVal = b.totalMarks || 0;
    } else if (heatMode === 'frequency') {
      aVal = a.frequency || 0;
      bVal = b.frequency || 0;
    } else {
      aVal = a.questionCount || 0;
      bVal = b.questionCount || 0;
    }
    return bVal - aVal;
  });

  return (
    <div className="grid grid-cols-4 gap-2 text-[10px]">
      {sortedConcepts.map((c) => {
        let value = 0;
        if (heatMode === 'averageMarks') value = c.averageMarks || 0;
        else if (heatMode === 'totalMarks') value = c.totalMarks || 0;
        else if (heatMode === 'frequency') value = c.frequency || 0;
        else value = c.questionCount || 0;
        const intensity = value / max;
        const bgClass =
          intensity === 0
            ? "bg-gray-100"
            : intensity < 0.34
            ? "bg-green-100"
            : intensity < 0.67
            ? "bg-yellow-200"
            : "bg-red-300";
        return (
          <div
            key={c.concept}
            className={cn(
              "rounded p-2 border flex flex-col items-start justify-between min-h-[60px]",
              bgClass
            )}
          >
            <div className="font-medium truncate w-full flex items-center justify-between gap-2">
              <span className="truncate">{c.concept}</span>
              <span className="flex flex-col items-end">
                {typeof c.averageMarks === 'number' && (
                  <span className="text-[10px] text-gray-700">Avg: {Number(c.averageMarks.toFixed(1))}m</span>
                )}
                {typeof c.totalMarks === 'number' && (
                  <span className="text-[10px] text-gray-700">Total: {Number(c.totalMarks.toFixed(1))}m</span>
                )}
                {typeof c.frequency === 'number' && (
                  <span className="text-[10px] text-gray-700">Freq: {c.frequency}</span>
                )}
              </span>
            </div>
            <div className="mt-1 flex flex-col gap-0.5">
              <div>Q: {c.questionCount}</div>
              <div className="flex flex-wrap gap-1 mt-1">
                {c.attempts.map((a) => (
                  <span key={a} className="bg-blue-100 text-blue-800 rounded px-1 py-0.5 text-[9px]">{a}</span>
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
