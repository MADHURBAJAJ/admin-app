"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Loader2, Target } from "lucide-react";
import { toast } from "sonner";

type ChapterRow = {
  chapter: string;
  total_hits: number;
  total_questions: number;
};

type TopicRow = {
  topic: string;
  total_hits: number;
  total_questions: number;
  chapters: string[];
};

type PracticeQuestion = {
  id: string;
  question_number: string;
  question_text: string;
  marks: number | null;
  section: string | null;
  difficulty_level: string | null;
};

export default function SmartPracticeTab() {
  const [subject, setSubject] = useState("Financial Reporting");

  const [chapters, setChapters] = useState<ChapterRow[]>([]);
  const [loadingChapters, setLoadingChapters] = useState(false);

  const [selectedChapters, setSelectedChapters] = useState<Set<string>>(
    new Set()
  );

  const [topics, setTopics] = useState<TopicRow[]>([]);
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<Set<string>>(
    new Set()
  );

  const [questionCount, setQuestionCount] = useState(10);
  const [loadingPractice, setLoadingPractice] = useState(false);
  const [practiceQuestions, setPracticeQuestions] = useState<
    PracticeQuestion[]
  >([]);

  // LOAD CHAPTERS on mount / subject change
  const loadChapters = async () => {
    try {
      setLoadingChapters(true);
      const res = await fetch(
        `/api/analytics/chapters?subject=${encodeURIComponent(subject)}`
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to load chapters");
        return;
      }
      setChapters(json.chapters || []);
      setSelectedChapters(new Set());
      setTopics([]);
      setSelectedTopics(new Set());
      setPracticeQuestions([]);
    } catch (err) {
      console.error(err);
      toast.error("Error loading chapters");
    } finally {
      setLoadingChapters(false);
    }
  };

  useEffect(() => {
    loadChapters();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When selectedChapters changes → load topics (merged)
  const loadTopics = async () => {
    if (selectedChapters.size === 0) {
      setTopics([]);
      return;
    }

    try {
      setLoadingTopics(true);

      // For simplicity, pick the FIRST selected chapter to fetch topics.
      // You can later extend to multi-chapter filter.
      const firstCh = Array.from(selectedChapters)[0];

      const res = await fetch(
        `/api/analytics/topics?subject=${encodeURIComponent(
          subject
        )}&chapter=${encodeURIComponent(firstCh)}`
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to load topics");
        return;
      }

      setTopics(json.topics || []);
      setSelectedTopics(new Set());
    } catch (err) {
      console.error(err);
      toast.error("Error loading topics");
    } finally {
      setLoadingTopics(false);
    }
  };

  useEffect(() => {
    loadTopics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedChapters]);

  const toggleChapter = (chapter: string, checked: boolean) => {
    setPracticeQuestions([]);
    setSelectedChapters((prev) => {
      const s = new Set(prev);
      checked ? s.add(chapter) : s.delete(chapter);
      return s;
    });
  };

  const toggleTopic = (topic: string, checked: boolean) => {
    setPracticeQuestions([]);
    setSelectedTopics((prev) => {
      const s = new Set(prev);
      checked ? s.add(topic) : s.delete(topic);
      return s;
    });
  };

  const generatePractice = async () => {
    if (selectedChapters.size === 0) {
      toast.error("Please select at least one chapter");
      return;
    }

    try {
      setLoadingPractice(true);

      const res = await fetch("/api/analytics/practice-set", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject,
          chapters: Array.from(selectedChapters),
          topics:
            selectedTopics.size > 0 ? Array.from(selectedTopics) : undefined,
          limit: questionCount,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Failed to generate practice set");
        return;
      }

      setPracticeQuestions(json.questions || []);
      if ((json.questions || []).length === 0) {
        toast("No questions found for this selection");
      }
    } catch (err) {
      console.error(err);
      toast.error("Error generating practice set");
    } finally {
      setLoadingPractice(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-bold text-lg flex items-center gap-2">
            <Target className="h-5 w-5" />
            Smart Practice — Student
          </h2>
          <p className="text-xs text-muted-foreground">
            Generate targeted practice sets by chapter and topic.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Label className="text-xs">Subject</Label>
          <Input
            className="h-8 w-48"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <Button size="sm" onClick={loadChapters} disabled={loadingChapters}>
            {loadingChapters && (
              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
            )}
            Refresh
          </Button>
        </div>
      </div>

      {/* FILTERS */}
      <div className="grid grid-cols-3 gap-4">
        {/* Chapters */}
        <div className="border rounded-md p-3 bg-white">
          <div className="flex justify-between mb-2">
            <h3 className="text-sm font-semibold">Chapters</h3>
            <span className="text-[11px] text-muted-foreground">
              {chapters.length} available
            </span>
          </div>

          <ScrollArea className="h-80">
            {loadingChapters ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading…
              </div>
            ) : (
              <div className="space-y-1">
                {chapters.map((ch) => {
                  const checked = selectedChapters.has(ch.chapter);
                  return (
                    <label
                      key={ch.chapter}
                      className="flex items-center gap-2 text-xs cursor-pointer"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(c) =>
                          toggleChapter(ch.chapter, Boolean(c))
                        }
                      />
                      <span>
                        {ch.chapter}
                        <span className="text-[10px] text-muted-foreground ml-1">
                          ({ch.total_hits} hits)
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </ScrollArea>
        </div>

        {/* Topics */}
        <div className="border rounded-md p-3 bg-white">
          <div className="flex justify-between mb-2">
            <h3 className="text-sm font-semibold">Topics</h3>
            <span className="text-[11px] text-muted-foreground">
              {topics.length} available
            </span>
          </div>

          <ScrollArea className="h-80">
            {loadingTopics ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading…
              </div>
            ) : selectedChapters.size === 0 ? (
              <p className="text-xs text-muted-foreground">
                Select at least one chapter to see topics.
              </p>
            ) : (
              <div className="space-y-1">
                {topics.map((t) => {
                  const checked = selectedTopics.has(t.topic);
                  return (
                    <label
                      key={t.topic}
                      className="flex items-center gap-2 text-xs cursor-pointer"
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={(c) =>
                          toggleTopic(t.topic, Boolean(c))
                        }
                      />
                      <span>
                        {t.topic}
                        <span className="text-[10px] text-muted-foreground ml-1">
                          ({t.total_hits} hits)
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </ScrollArea>

          <p className="mt-2 text-[10px] text-muted-foreground">
            Tip: You can leave topics unselected to get a **mixed** practice set
            from all topics in the chosen chapters.
          </p>
        </div>

        {/* Controls + Question Count */}
        <div className="border rounded-md p-3 bg-white space-y-3">
          <div>
            <Label className="text-xs">Number of Questions</Label>
            <Input
              type="number"
              className="h-8 w-24 mt-1"
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value) || 0)}
              min={1}
              max={100}
            />
          </div>

          <Button
            className="w-full"
            onClick={generatePractice}
            disabled={loadingPractice}
          >
            {loadingPractice && (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            )}
            Generate Practice Set
          </Button>

          <p className="text-[11px] text-muted-foreground">
            This practice set is generated purely from **past PYP/RTP/MTP**
            questions and mapped topics.
          </p>
        </div>
      </div>

      {/* PRACTICE QUESTIONS */}
      <div className="border rounded-md p-3 bg-white">
        <h3 className="text-sm font-semibold mb-2">Questions</h3>
        <ScrollArea className="h-80">
          {loadingPractice ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Generating practice set…
            </div>
          ) : practiceQuestions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No questions yet. Select chapters and click "Generate Practice
              Set".
            </p>
          ) : (
            <div className="space-y-2">
              {practiceQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="border rounded-md p-2 text-xs bg-muted/20"
                >
                  <div className="flex justify-between mb-1">
                    <span className="font-semibold">
                      {idx + 1}. Q{q.question_number}
                    </span>
                    <span className="text-[10px] text-muted-foreground">
                      {q.marks ? `${q.marks} marks` : ""}
                    </span>
                  </div>
                  <p className="whitespace-pre-line leading-snug">
                    {q.question_text}
                  </p>
                  <div className="mt-1 text-[10px] text-muted-foreground flex gap-2">
                    <span>Section: {q.section ?? "-"}</span>
                    <span>Difficulty: {q.difficulty_level ?? "-"}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ScrollArea>
      </div>
    </div>
  );
}
