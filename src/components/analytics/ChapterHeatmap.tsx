"use client";

import { cn } from "@/lib/utils";

type ChapterStat = {
  chapter: string;
  questionCount: number;
  topicCount: number;
  averageMarks?: number;
  totalMarks?: number;
  frequency?: number;
};


type Props = {
  chapters: ChapterStat[];
  heatMode?: 'averageMarks' | 'questionCount' | 'totalMarks' | 'frequency';
  onClickChapterAction?: (chapter: string) => void;
};

export default function ChapterHeatmap({ chapters, heatMode = 'averageMarks', onClickChapterAction }: Props) {
  if (!chapters || chapters.length === 0) {
    return (
      <div className="text-xs text-muted-foreground">
        No data available to render heatmap.
      </div>
    );
  }

  // Find max for selected heat mode
  let max = 1;
  if (heatMode === 'averageMarks') {
    max = Math.max(...chapters.map((c) => c.averageMarks || 0)) || 1;
  } else if (heatMode === 'totalMarks') {
    max = Math.max(...chapters.map((c) => c.totalMarks || 0)) || 1;
  } else if (heatMode === 'frequency') {
    max = Math.max(...chapters.map((c) => c.frequency || 0)) || 1;
  } else {
    max = Math.max(...chapters.map((c) => c.questionCount || 0)) || 1;
  }

  // Sort chapters by selected value (descending)
  const sortedChapters = [...chapters].sort((a, b) => {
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
    <div className="grid grid-cols-6 gap-2 text-[10px]">
  {sortedChapters.map((ch) => {
        let value = 0;
        if (heatMode === 'averageMarks') value = ch.averageMarks || 0;
        else if (heatMode === 'totalMarks') value = ch.totalMarks || 0;
        else if (heatMode === 'frequency') value = ch.frequency || 0;
        else value = ch.questionCount || 0;
        const intensity = value / max; // 0 → 1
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
            key={ch.chapter}
            className={cn(
              "rounded p-2 border flex flex-col items-start justify-between min-h-[60px] cursor-pointer",
              bgClass
            )}
            onClick={() => onClickChapterAction?.(ch.chapter)}
          >
            <div className="font-medium truncate w-full flex items-center justify-between gap-2">
              <span className="truncate">{ch.chapter}</span>
              <span className="flex flex-col items-end">
                {typeof ch.averageMarks === 'number' && (
                  <span className="text-[10px] text-gray-700">Avg: {Number(ch.averageMarks.toFixed(1))}m</span>
                )}
                {typeof ch.totalMarks === 'number' && (
                  <span className="text-[10px] text-gray-700">Total: {Number(ch.totalMarks.toFixed(1))}m</span>
                )}
                {typeof ch.frequency === 'number' && (
                  <span className="text-[10px] text-gray-700">Freq: {ch.frequency}</span>
                )}
              </span>
            </div>
            <div className="mt-1 flex flex-col gap-0.5">
              <div>Q: {ch.questionCount}</div>
              <div>Topics: {ch.topicCount}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
