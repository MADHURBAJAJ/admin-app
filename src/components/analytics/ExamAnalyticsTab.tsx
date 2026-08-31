"use client";

import React, { useEffect, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import AnalyticsTable from "./AnalyticsTable";
import type { AnalyticsJson } from "./examAnalyticsTypes";
import HeatmapPanel from "./HeatmapPanel";
import { Mapping, PypAnalyticsMatcher } from "./PypAnalyticsMatcher";
import { HierarchySelector, SimpleItem as HierarchyItem } from "@/components/common/HierarchySelector";
import { supabase } from "@/lib/supabaseClient";

/**
 * Minimal, clean ExamAnalyticsTab with four tabs:
 * - Upload: paste raw JSON rows to load analytics
 * - Analytics: renders AnalyticsTable
 * - Heatmap: renders HeatmapPanel
 * - Matcher: renders PypAnalyticsMatcher
 */

type RawRow = {
  chapter_name?: string;
  chapter_no?: number;
  topic_name?: string;
  topic_no?: number;
  concept_name?: string;
  subtopic_name?: string | null;
  attempt?: string;
  question_no?: string | number;
  question_text?: string;
  full_question_text?: string;
  prompt?: string;
  marks?: number | string | null;
};

function normalizeRaw(rows: RawRow[]): AnalyticsJson[] {
  const chapterMap = new Map<string, AnalyticsJson>();
  rows.forEach((row, idx) => {
    const chapterName = row.chapter_name?.trim() || `Chapter ${idx + 1}`;
    const chapterKey = chapterName.toLowerCase();
    if (!chapterMap.has(chapterKey)) {
      chapterMap.set(chapterKey, {
        chapter_no: typeof row.chapter_no === "number" ? row.chapter_no : chapterMap.size + 1,
        chapter_name: chapterName,
        topics: [],
      });
    }
    const chapter = chapterMap.get(chapterKey)!;

    const topicName = row.topic_name?.trim() || "Untitled Topic";
    const topicKey = topicName.toLowerCase();
    let topic = chapter.topics.find((t) => t.topic_name.toLowerCase() === topicKey);
    if (!topic) {
      topic = {
        topic_no: typeof row.topic_no === "number" ? row.topic_no : chapter.topics.length + 1,
        topic_name: topicName,
        subtopics: [],
        concepts: [],
      } as any;
      chapter.topics.push(topic);
    }

    const conceptName = row.concept_name?.trim() || "Untitled Concept";
    let concept = topic.concepts.find((c: any) => c.concept_name.toLowerCase() === conceptName.toLowerCase());
    if (!concept) {
      concept = { concept_name: conceptName, times_asked: 0, questions: [] } as any;
      topic.concepts.push(concept);
    }

    const marksVal = typeof row.marks === "number"
      ? row.marks
      : typeof row.marks === "string"
        ? Number.parseFloat(row.marks) || 0
        : 0;

    concept.times_asked += 1;
    concept.questions.push({
      attempt: row.attempt || "",
      question_no: String(row.question_no ?? concept.questions.length + 1),
      question_text: row.question_text || row.full_question_text || row.prompt || "",
      marks: marksVal,
    });
  });

  return Array.from(chapterMap.values());
}

export default function ExamAnalyticsTab() {
  const [activeTab, setActiveTab] = useState<"upload" | "analytics" | "heatmap" | "matcher">("upload");
  const [jsonInput, setJsonInput] = useState<string>("");
  const [analyticsData, setAnalyticsData] = useState<AnalyticsJson[]>([]);
  const [pypData] = useState<any[]>([]);
  const [mappings, setMappings] = useState<Mapping[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  // Selection state for course / level / group / paper / subject in analytics tab.
  // Reuse the same hierarchy APIs as the PYP dashboard.
  const [courses, setCourses] = useState<HierarchyItem[]>([]);
  const [levels, setLevels] = useState<HierarchyItem[]>([]);
  const [groups, setGroups] = useState<HierarchyItem[]>([]);
  const [papers, setPapers] = useState<HierarchyItem[]>([]);
  const [subjects, setSubjects] = useState<HierarchyItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [selectedLevelId, setSelectedLevelId] = useState<string>("");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [selectedPaperId, setSelectedPaperId] = useState<string>("");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");

  // Load courses once (same as PypPage)
  useEffect(() => {
    const normalize = (rows: any[] = [], key: string): HierarchyItem[] =>
      rows.map((r) => ({ id: r.id as string, name: r[key] as string }));

    const loadCourses = async () => {
      const { data, error } = await supabase.from("courses").select("*");
      if (error) {
        console.error("[ExamAnalyticsTab] Error loading courses:", error.message);
        return;
      }
      setCourses(normalize(data || [], "course_name"));
    };

    loadCourses();
  }, []);

  // Auto-load analytics from Supabase (via API) if available
  useEffect(() => {
    let cancelled = false;
    const fetchData = async () => {
      try {
        setLoading(true);
        const res = await fetch("/api/analytics/fetch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok || !json?.success) {
          setError(json?.error || "Failed to load analytics data");
          return;
        }
        const normalized = normalizeRaw((json.data || []) as RawRow[]);
        setAnalyticsData(normalized);
        if (normalized.length > 0) {
          setActiveTab("analytics");
        }
      } catch (e: any) {
        if (!cancelled) setError(e?.message || "Failed to load analytics data");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchData();
    return () => {
      cancelled = true;
    };
  }, []);

  const hasData = analyticsData.length > 0;

  const onUpload = () => {
    setError(null);
    try {
      const parsed = JSON.parse(jsonInput || "[]");
      if (!Array.isArray(parsed)) {
        throw new Error("Expected an array of rows");
      }
      const normalized = normalizeRaw(parsed as RawRow[]);
      setAnalyticsData(normalized);
      setActiveTab("analytics");
    } catch (e: any) {
      setError(e?.message || "Invalid JSON");
    }
  };

  const onMatch = (mapping: Mapping) => setMappings((prev) => [...prev, mapping]);

  // Handlers to load hierarchy options, mirroring /api/pypHierarchy usage in PypPage
  const handleCourseChange = async (cid: string) => {
    // Reset hierarchy below course, identical to PypPage logic
    setSelectedCourseId(cid);
    setSelectedLevelId("");
    setSelectedGroupId("");
    setSelectedPaperId("");
    setSelectedSubjectId("");
    setLevels([]);
    setGroups([]);
    setPapers([]);
    setSubjects([]);

    if (!cid) return;

    const res = await fetch(`/api/pypHierarchy?course_id=${cid}`);
    const json = await res.json();
    setLevels((json.levels || []) as HierarchyItem[]);
  };

  const handleLevelChange = async (lid: string) => {
    setSelectedLevelId(lid);
    setSelectedGroupId("");
    setSelectedPaperId("");
    setSelectedSubjectId("");
    setGroups([]);
    setPapers([]);
    setSubjects([]);

    if (!selectedCourseId || !lid) return;

    const res = await fetch(
      `/api/pypHierarchy?course_id=${selectedCourseId}&level_id=${lid}`
    );
    const json = await res.json();
    const g = (json.groups || []) as HierarchyItem[];
    setGroups(g);

    // If the level has no groups but backend already returns papers, populate papers
    if ((!g || g.length === 0) && Array.isArray(json.papers) && json.papers.length > 0) {
      setPapers((json.papers || []) as HierarchyItem[]);
      // Do NOT auto-select a paper here; user must choose Paper or Subject explicitly.
    }
  };

  const handleGroupChange = async (gid: string) => {
    setSelectedGroupId(gid);
    setSelectedPaperId("");
    setSelectedSubjectId("");
    setPapers([]);
    setSubjects([]);

    if (!selectedCourseId || !selectedLevelId || !gid) return;

    const res = await fetch(
      `/api/pypHierarchy?course_id=${selectedCourseId}&level_id=${selectedLevelId}&group_id=${gid}`
    );
    const json = await res.json();
    setPapers((json.papers || []) as HierarchyItem[]);
  };

  const handlePaperChange = async (pid: string) => {
    setSelectedPaperId(pid);
    setSelectedSubjectId("");
    setSubjects([]);

    if (!selectedCourseId || !selectedLevelId || !pid) return;

    const res = await fetch(
      `/api/pypHierarchy?course_id=${selectedCourseId}&level_id=${selectedLevelId}&group_id=${selectedGroupId}&paper_id=${pid}`
    );
    const json = await res.json();
    setSubjects((json.subjects || []) as HierarchyItem[]);
  };

  const handleSubjectChange = (sid: string) => {
    setSelectedSubjectId(sid);
  };

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
        <TabsList>
          <TabsTrigger value="upload">Upload</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="heatmap">Heatmap</TabsTrigger>
          <TabsTrigger value="matcher">Matcher</TabsTrigger>
        </TabsList>

        <TabsContent value="upload" className="space-y-3">
          <p className="text-sm text-muted-foreground">Paste analytics JSON (array of rows) to visualize.</p>
          <textarea
            className="w-full min-h-[180px] p-2 border rounded"
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            placeholder='[ { "chapter_name": "Ch 1", "topic_name": "Intro", "concept_name": "Basics", "attempt": "May 2024", "question_no": "1", "marks": 5 } ]'
          />
          <div className="flex items-center gap-2">
            <Button type="button" onClick={onUpload}>Load Analytics</Button>
            {error && <span className="text-sm text-red-600">{error}</span>}
            {loading && <span className="text-sm text-muted-foreground">Loading from Supabase…</span>}
          </div>
        </TabsContent>

        <TabsContent value="analytics">
          {loading ? (
            <div className="rounded border bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
              Loading analytics…
            </div>
          ) : !hasData ? (
            <div className="rounded border bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
              No analytics loaded. Use the Upload tab first.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Shared hierarchy selector to choose course / paper / subject context for analytics */}
              <HierarchySelector
                courses={courses}
                levels={levels}
                groups={groups}
                papers={papers}
                subjects={subjects}
                courseId={selectedCourseId}
                levelId={selectedLevelId}
                groupId={selectedGroupId}
                paperId={selectedPaperId}
                subjectId={selectedSubjectId}
                onCourseChange={handleCourseChange}
                onLevelChange={handleLevelChange}
                onGroupChange={handleGroupChange}
                onPaperChange={handlePaperChange}
                onSubjectChange={handleSubjectChange}
              />

              {!selectedSubjectId && !selectedPaperId ? (
                <div className="rounded border bg-muted/30 px-4 py-6 text-xs text-muted-foreground">
                  Select a Subject or Paper above to view analytics and run practice/generation.
                </div>
              ) : (
                <div className="rounded border bg-card shadow-sm">
                  <AnalyticsTable
                    analyticsData={analyticsData}
                    chapterTree={analyticsData as any}
                    subjectId={selectedSubjectId || null}
                    paperId={selectedPaperId || null}
                  />
                </div>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="heatmap">
          {loading ? (
            <div className="rounded border bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
              Loading analytics…
            </div>
          ) : !hasData ? (
            <div className="rounded border bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
              No analytics loaded. Use the Upload tab first.
            </div>
          ) : (
            <div className="rounded border bg-card shadow-sm">
              <HeatmapPanel data={analyticsData} />
            </div>
          )}
        </TabsContent>

        <TabsContent value="matcher">
          {loading ? (
            <div className="rounded border bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
              Loading analytics…
            </div>
          ) : !hasData ? (
            <div className="rounded border bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
              Upload analytics data to match with PYP questions.
            </div>
          ) : (
            <div className="rounded border bg-card shadow-sm">
              <PypAnalyticsMatcher
                analyticsData={analyticsData}
                pypData={pypData}
                mappings={mappings}
                onMatch={onMatch}
              />
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
