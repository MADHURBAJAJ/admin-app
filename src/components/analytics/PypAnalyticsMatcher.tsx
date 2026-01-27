import React, { useState, useMemo } from "react";

export type AnalyticsQuestion = {
  id: string;
  label: string;
  chapter: string;
  attempt: string;
  nodeId: string;
};

export type PypQuestion = {
  id: string;
  question_number: string;
  question_text: string;
};

export type Mapping = {
  analyticsQuestionId: string;
  pypQuestionId: string;
};

export type PypAnalyticsMatcherProps = {
  analyticsQuestions: AnalyticsQuestion[];
  pypQuestions: PypQuestion[];
  mappings: Mapping[];
  onMatch: (mapping: Mapping) => void;
};

export type PypAnalyticsMatcherRawProps = {
  analyticsData: any[]; // raw analyticsData (nested)
  pypData: any[]; // raw PYP data (flat or nested)
  mappings: Mapping[];
  onMatch: (mapping: Mapping) => void;
};

export function PypAnalyticsMatcher({
  analyticsData,
  pypData,
  mappings,
  onMatch,
}: PypAnalyticsMatcherRawProps) {
  // Flatten analyticsData to AnalyticsQuestion[]
  const analyticsQuestions = useMemo(() => {
    const result: AnalyticsQuestion[] = [];
    (analyticsData || []).forEach((chapter: any) => {
      const chapterName = chapter.chapter_name || chapter.title || "";
      (chapter.topics || []).forEach((topic: any) => {
        (topic.concepts || []).forEach((concept: any) => {
          (concept.questions || []).forEach((q: any) => {
            result.push({
              id: `${chapterName}|${topic.topic_name}|${concept.concept_name}|${q.attempt}|${q.question_no}`,
              label: q.question_text || q.prompt || q.question_no || "",
              chapter: chapterName,
              attempt: q.attempt || "",
              nodeId: concept.node_id || concept.id || "",
            });
          });
        });
        // If subtopics exist, include those too
        (topic.subtopics || []).forEach((sub: any) => {
          (sub.concepts || []).forEach((concept: any) => {
            (concept.questions || []).forEach((q: any) => {
              result.push({
                id: `${chapterName}|${topic.topic_name}|${sub.subtopic_name}|${concept.concept_name}|${q.attempt}|${q.question_no}`,
                label: q.question_text || q.prompt || q.question_no || "",
                chapter: chapterName,
                attempt: q.attempt || "",
                nodeId: concept.node_id || concept.id || "",
              });
            });
          });
        });
      });
    });
    return result;
  }, [analyticsData]);

  // Flatten pypData to PypQuestion[]
  const pypQuestions = useMemo(() => {
    // If pypData is already flat, just map
    if (!Array.isArray(pypData)) return [];
    if (pypData.length && pypData[0]?.question_number) {
      return pypData.map((q: any) => ({
        id: q.id || q.question_number,
        question_number: q.question_number,
        question_text: q.question_text || q.text || "",
      }));
    }
    // If nested, flatten
    const result: PypQuestion[] = [];
    (pypData || []).forEach((paper: any) => {
      (paper.questions || []).forEach((q: any) => {
        result.push({
          id: q.id || q.question_number,
          question_number: q.question_number,
          question_text: q.question_text || q.text || "",
        });
      });
    });
    return result;
  }, [pypData]);

  const [selectedChapter, setSelectedChapter] = useState<string | null>(null);
  const [selectedAttempt, setSelectedAttempt] = useState<string | null>(null);
  const [selectedAnalyticsId, setSelectedAnalyticsId] = useState<string | null>(null);
  const [selectedPypId, setSelectedPypId] = useState<string | null>(null);

  // Get unique chapters
  const chapters = useMemo(() => {
    const set = new Set<string>();
    analyticsQuestions.forEach(q => {
      if (q.chapter) set.add(q.chapter);
    });
    return Array.from(set);
  }, [analyticsQuestions]);

  // Get unique attempts for current chapter
  const attempts = useMemo(() => {
    const set = new Set<string>();
    analyticsQuestions.forEach(q => {
      if ((!selectedChapter || q.chapter === selectedChapter) && q.attempt) set.add(q.attempt);
    });
    return Array.from(set);
  }, [analyticsQuestions, selectedChapter]);

  // Filter questions by selected chapter and attempt
  const filteredAnalyticsQuestions = useMemo(() => {
    return analyticsQuestions.filter(q => {
      if (selectedChapter && selectedAttempt) {
        return q.chapter === selectedChapter && q.attempt === selectedAttempt;
      } else if (selectedChapter) {
        return q.chapter === selectedChapter;
      } else if (selectedAttempt) {
        return q.attempt === selectedAttempt;
      } else {
        return true;
      }
    });
  }, [analyticsQuestions, selectedChapter, selectedAttempt]);

  function handleMap() {
    if (selectedAnalyticsId && selectedPypId) {
      onMatch({ analyticsQuestionId: selectedAnalyticsId, pypQuestionId: selectedPypId });
      setSelectedAnalyticsId(null);
      setSelectedPypId(null);
    }
  }

  return (
    <div className="flex gap-6">
      {/* Analytics Questions */}
      <div className="flex-1 border rounded p-2">
        <h3 className="font-semibold mb-2">Analytics Questions</h3>
        {/* Chapter selection */}
        <div className="mb-2">
          <span className="text-xs font-medium">Select Chapter:</span>
          <div className="flex flex-wrap gap-2 mt-1">
            {chapters.map(chapter => (
              <button
                key={chapter}
                className={`px-2 py-1 rounded text-xs border ${selectedChapter === chapter ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}
                onClick={() => {
                  setSelectedChapter(chapter);
                  setSelectedAttempt(null);
                  setSelectedAnalyticsId(null);
                }}
              >
                {chapter}
              </button>
            ))}
          </div>
        </div>
        {/* Attempt selection */}
        <div className="mb-2">
          <span className="text-xs font-medium">Select Attempt:</span>
          <div className="flex flex-wrap gap-2 mt-1">
            {attempts.map(attempt => (
              <button
                key={attempt}
                className={`px-2 py-1 rounded text-xs border ${selectedAttempt === attempt ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}
                onClick={() => {
                  setSelectedAttempt(attempt);
                  setSelectedAnalyticsId(null);
                }}
              >
                {attempt}
              </button>
            ))}
          </div>
        </div>
        <ul className="space-y-1 max-h-64 overflow-y-auto">
          {(!selectedChapter || !selectedAttempt) && (
            <li className="text-xs text-gray-400">Select a chapter and attempt to view questions.</li>
          )}
          {selectedChapter && selectedAttempt && filteredAnalyticsQuestions.length === 0 && (
            <li className="text-xs text-gray-400">No analytics questions for this chapter/attempt.</li>
          )}
          {filteredAnalyticsQuestions.map((q) => (
            <li
              key={q.id}
              className={`p-2 rounded cursor-pointer ${selectedAnalyticsId === q.id ? "bg-blue-100" : "hover:bg-gray-100"}`}
              onClick={() => setSelectedAnalyticsId(q.id)}
            >
              <div className="text-xs text-gray-500">ID: {q.id} · {q.chapter} · {q.attempt}</div>
              <div className="font-medium text-sm">{q.label}</div>
            </li>
          ))}
        </ul>
      </div>
      {/* PYP Questions */}
      <div className="flex-1 border rounded p-2">
        <h3 className="font-semibold mb-2">PYP Questions</h3>
        <ul className="space-y-1 max-h-64 overflow-y-auto">
          {pypQuestions.map((q) => (
            <li
              key={q.id}
              className={`p-2 rounded cursor-pointer ${selectedPypId === q.id ? "bg-green-100" : "hover:bg-gray-100"}`}
              onClick={() => setSelectedPypId(q.id)}
            >
              <div className="text-xs text-gray-500">Q{q.question_number}</div>
              <div className="text-sm">{q.question_text.slice(0, 80)}{q.question_text.length > 80 ? "..." : ""}</div>
            </li>
          ))}
        </ul>
      </div>
      {/* Map Button */}
      <div className="flex flex-col justify-center items-center">
        <button
          className="px-4 py-2 bg-blue-600 text-white rounded disabled:bg-gray-300"
          disabled={!selectedAnalyticsId || !selectedPypId}
          onClick={handleMap}
        >
          Map Selected
        </button>
      </div>
      {/* Current Mappings */}
      <div className="flex-1 border rounded p-2">
        <h3 className="font-semibold mb-2">Current Mappings</h3>
        <ul className="space-y-1 max-h-64 overflow-y-auto text-xs">
          {mappings.map((m, i) => (
            <li key={i} className="p-1 border-b last:border-b-0">
              Analytics: <span className="font-mono">{m.analyticsQuestionId}</span> → PYP: <span className="font-mono">{m.pypQuestionId}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
