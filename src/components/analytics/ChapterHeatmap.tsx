"use client";

import { cn } from "@/lib/utils";

type ChapterStat = {
  chapter: string;
  questionCount: number;
  topicCount: number;
};

type Props = {
  chapters: ChapterStat[];
};

export default function ChapterHeatmap({ chapters }: Props) {
  if (!chapters || chapters.length === 0) {
    return (
      <div className="text-xs text-muted-foreground">
        No data available to render heatmap.
      </div>
    );
  }

  // find max questions to scale intensity
  const maxQuestions = Math.max(...chapters.map((c) => c.questionCount || 0)) || 1;

  return (
    <div className="grid grid-cols-6 gap-2 text-[10px]">
      {chapters.map((ch) => {
        const intensity = ch.questionCount / maxQuestions; // 0 → 1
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
              "rounded p-2 border flex flex-col items-start justify-between min-h-[60px]",
              bgClass
            )}
          >
            <div className="font-medium truncate w-full">{ch.chapter}</div>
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
