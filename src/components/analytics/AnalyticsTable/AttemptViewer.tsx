"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import type { AnalyticsJson } from "../examAnalyticsTypes";

export type AttemptScope = "chapter" | "topic";

export interface AttemptViewerProps {
  openAttempt: null | {
    attempt: string;
    scope: AttemptScope;
    chapter: AnalyticsJson;
    topic?: AnalyticsJson["topics"][number];
    items: Array<{ question: any; concept: any; topic: any; chapter: any }>;
    totalMarks: number;
  };
  onClose: () => void;
  onOpenQuestion: (payload: { question: any; concept: any; topic: any; chapter: any }) => void;
}

export function AttemptViewer({ openAttempt, onClose, onOpenQuestion }: AttemptViewerProps) {
  if (!openAttempt) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg shadow-lg p-6 max-w-2xl w-full relative">
        <button
          className="absolute top-2 right-2 text-gray-500 hover:text-black"
          onClick={onClose}
        >
          &times;
        </button>
        <div className="mb-2 text-xs text-gray-500">
          <b>Attempt:</b> {openAttempt.attempt}
          {openAttempt.scope === "topic" ? (
            <>
              {" "}| <b>Topic:</b> {openAttempt.topic?.topic_name} {" "}| <b>Chapter:</b>{" "}
              {openAttempt.chapter?.chapter_name}
            </>
          ) : (
            <>
              {" "}| <b>Chapter:</b> {openAttempt.chapter?.chapter_name}
            </>
          )}
        </div>
        <div className="mb-3 text-sm text-gray-700">
          <b>{openAttempt.items.length}</b> questions | <b>{String(openAttempt.totalMarks)}</b> marks
        </div>
  <div className="max-h-[50vh] overflow-y-auto divide-y">
          {openAttempt.items.length > 0 ? (
            openAttempt.items.map((it, idx) => (
              <div key={idx} className="py-2 flex items-start justify-between gap-3">
                <div className="text-sm">
                  <div className="font-mono text-xs text-gray-600">
                    Q{it.question.question_no} · {it.question.attempt} ·
                    {typeof it.question.marks === "number" && !isNaN(it.question.marks)
                      ? it.question.marks
                      : 0}
                    m
                  </div>
                  <div className="text-gray-900 text-sm">{it.question.question_text}</div>
                  <div className="text-xs text-gray-600">
                    {it.topic.topic_name} • {it.concept.concept_name}
                  </div>
                </div>
                <button
                  className="text-xs px-2 py-1 border rounded bg-blue-50 hover:bg-blue-100 text-blue-700"
                  onClick={() => onOpenQuestion({
                    question: it.question,
                    concept: it.concept,
                    topic: it.topic,
                    chapter: it.chapter,
                  })}
                >
                  Open
                </button>
              </div>
            ))
          ) : (
            <div className="text-sm text-gray-500">
              No questions for this attempt in this scope.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default AttemptViewer;
