"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";

import ChapterHeatmap from "./ChapterHeatmap";
import TopicFrequencyTable from "./TopicFrequencyTable";
import AIRecommendations from "./AIRecommendations";
import QuestionDrawer from "./QuestionDrawer";

import { Loader2, BarChart3 } from "lucide-react";

type SimpleItem = { id: string; name: string };

const normalize = (rows: any[] | null | undefined, key: string): SimpleItem[] =>
  (rows || []).map((r) => ({
    id: r.id as string,
    name: r[key] as string,
  }));

type ChapterStat = {
  chapter: string;
  questionCount: number;
  topicCount: number;
};

type TopicStat = {
  topic: string;
  chapter: string;
  count: number;
};

export default function ExamAnalyticsTab() {
  const [courses, setCourses] = useState<SimpleItem[]>([]);
  const [levels, setLevels] = useState<SimpleItem[]>([]);
  const [groups, setGroups] = useState<SimpleItem[]>([]);
  const [papers, setPapers] = useState<SimpleItem[]>([]);
  const [subjects, setSubjects] = useState<SimpleItem[]>([]);

  const [selectedCourse, setSelectedCourse] = useState("");
  const [selectedLevel, setSelectedLevel] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("");
  const [selectedPaper, setSelectedPaper] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("");

  const [chapterStats, setChapterStats] = useState<ChapterStat[]>([]);
  const [topicStats, setTopicStats] = useState<TopicStat[]>([]);
  const [loading, setLoading] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTopic, setDrawerTopic] = useState<string | null>(null);
  const [drawerQuestions, setDrawerQuestions] = useState<any[]>([]);

  /* ------------------------------------------------------------------
   * 1️⃣ LOAD COURSES
   * ------------------------------------------------------------------ */
  useEffect(() => {
    const loadCourses = async () => {
      console.log("🔵 [Analytics] Loading courses...");
      const { data, error } = await supabase
        .from("courses")
        .select("id, course_name");

      if (error) {
        console.error("🔴 [Analytics] Error loading courses:", error.message);
        return;
      }

      const norm = normalize(data, "course_name");
      console.log("🔵 [Analytics] Courses:", norm);
      setCourses(norm);
    };

    loadCourses();
  }, []);

  /* ------------------------------------------------------------------
   * 2️⃣ LOAD LEVELS when course changes
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (!selectedCourse) {
      setLevels([]);
      setGroups([]);
      setPapers([]);
      setSubjects([]);
      setSelectedLevel("");
      setSelectedGroup("");
      setSelectedPaper("");
      setSelectedSubject("");
      return;
    }

    const loadLevels = async () => {
      console.log("🔵 [Analytics] Loading levels for course:", selectedCourse);
      const { data, error } = await supabase
        .from("levels")
        .select("id, level_name")
        .eq("course_id", selectedCourse);

      if (error) {
        console.error("🔴 [Analytics] Error loading levels:", error.message);
        return;
      }

      const norm = normalize(data, "level_name");
      console.log("🔵 [Analytics] Levels:", norm);
      setLevels(norm);
    };

    loadLevels();
  }, [selectedCourse]);

  /* ------------------------------------------------------------------
   * 3️⃣ LOAD GROUPS when level changes
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (!selectedLevel) {
      setGroups([]);
      setPapers([]);
      setSubjects([]);
      setSelectedGroup("");
      setSelectedPaper("");
      setSelectedSubject("");
      return;
    }

    const loadGroups = async () => {
      console.log("🔵 [Analytics] Loading groups for level:", selectedLevel);
      const { data, error } = await supabase
        .from("groups")
        .select("id, group_name")
        .eq("level_id", selectedLevel);

      if (error) {
        console.error("🔴 [Analytics] Error loading groups:", error.message);
        return;
      }

      const norm = normalize(data, "group_name");
      console.log("🔵 [Analytics] Groups:", norm);
      setGroups(norm);
    };

    loadGroups();
  }, [selectedLevel]);

  /* ------------------------------------------------------------------
   * 4️⃣ LOAD PAPERS when group changes
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (!selectedGroup) {
      setPapers([]);
      setSubjects([]);
      setSelectedPaper("");
      setSelectedSubject("");
      return;
    }

    const loadPapers = async () => {
      console.log("🔵 [Analytics] Loading papers for group:", selectedGroup);
      const { data, error } = await supabase
        .from("papers")
        .select("id, paper_title")
        .eq("group_id", selectedGroup);

      if (error) {
        console.error("🔴 [Analytics] Error loading papers:", error.message);
        return;
      }

      const norm = normalize(data, "paper_title");
      console.log("🔵 [Analytics] Papers:", norm);
      setPapers(norm);
    };

    loadPapers();
  }, [selectedGroup]);

  /* ------------------------------------------------------------------
   * 5️⃣ LOAD SUBJECTS when paper changes
   *    ⚠ Some courses have NO subjects at all → then `subjects` will stay []
   * ------------------------------------------------------------------ */
  useEffect(() => {
    if (!selectedPaper) {
      setSubjects([]);
      setSelectedSubject("");
      return;
    }

    const loadSubjects = async () => {
      console.log("🔵 [Analytics] Loading subjects for paper:", selectedPaper);
      const { data, error } = await supabase
        .from("subjects")
        .select("id, subject_name")
        .eq("paper_id", selectedPaper);

      if (error) {
        console.error("🔴 [Analytics] Error loading subjects:", error.message);
        return;
      }

      const norm = normalize(data, "subject_name");
      console.log("🔵 [Analytics] Subjects:", norm);
      setSubjects(norm);
    };

    loadSubjects();
  }, [selectedPaper]);

  /* ------------------------------------------------------------------
   * 6️⃣ LOAD ANALYTICS
   *
   * Rules:
   * - If `subjects.length > 0` → we MUST use selectedSubject (filter via subject_name)
   * - If `subjects.length === 0` → we MUST use selectedPaper (filter via paper_id)
   * - Min: one of them must be present (your rule)
   * ------------------------------------------------------------------ */
  useEffect(() => {
    const loadAnalytics = async () => {
      console.log("🔵 [Analytics] loadAnalytics triggered with:", {
        selectedCourse,
        selectedLevel,
        selectedGroup,
        selectedPaper,
        selectedSubject,
        subjectsCount: subjects.length,
      });

      // Guard: need at least course + group; but core is paper or subject
      if (!selectedPaper && subjects.length === 0) {
        console.log(
          "🟡 [Analytics] No paper selected and no subjects exist → cannot load analytics yet."
        );
        setChapterStats([]);
        setTopicStats([]);
        return;
      }

      // Decide filter mode
      const hasSubjects = subjects.length > 0;

      if (hasSubjects && !selectedSubject) {
        console.log(
          "🟡 [Analytics] Subjects exist but no subject selected → waiting for subject selection."
        );
        setChapterStats([]);
        setTopicStats([]);
        return;
      }

      setLoading(true);

      let query = supabase.from("exam_topic_index").select("*");

      if (hasSubjects) {
        // Filter by SUBJECT NAME (text) because exam_topic_index.subject is a text field.
        const subjRow = subjects.find((s) => s.id === selectedSubject);
        const subjectName = subjRow?.name;

        console.log("🔵 [Analytics] Filtering by subject:", {
          selectedSubject,
          subjectName,
        });

        if (!subjectName) {
          console.warn(
            "🟡 [Analytics] No matching subjectName found for selectedSubject."
          );
          setLoading(false);
          setChapterStats([]);
          setTopicStats([]);
          return;
        }

        query = query.eq("subject", subjectName);
      } else {
  // No subjects in this structure → filter by curriculum paper
  console.log("🔵 [Analytics] Filtering by curriculum_paper_id:", selectedPaper);

  if (!selectedPaper) {
    setLoading(false);
    setChapterStats([]);
    setTopicStats([]);
    return;
  }

  // ⭐ IMPORTANT: exam_topic_index now stores curriculum_paper_id
  query = query.eq("curriculum_paper_id", selectedPaper);
}


      const { data, error } = await query;

      if (error) {
        console.error("🔴 [Analytics] Error loading exam_topic_index:", error.message);
        setLoading(false);
        setChapterStats([]);
        setTopicStats([]);
        return;
      }

      console.log("🔵 [Analytics] exam_topic_index rows:", data);

      // ---------------- Aggregate by chapter ----------------

// STEP 1: Load chapter names for display
const chapterIds = Array.from(new Set((data || []).map((r) => r.chapter_id)));

const { data: chapterInfo } = await supabase
  .from("chapters")
  .select("id, chapter_name")
  .in("id", chapterIds);

const chapterNameMap: Record<string, string> = {};
(chapterInfo || []).forEach((c) => {
  chapterNameMap[c.id] = c.chapter_name;
});

const chapterMap = new Map<
  string,
  { chapter: string; questionIds: Set<string>; topics: Set<string> }
>();

const topicMap = new Map<
  string,
  { topic: string; chapter: string; count: number }
>();

(data || []).forEach((row: any) => {
  const chapterName =
    chapterNameMap[row.chapter_id] || "Unknown Chapter";

  const topicName = row.topic_name || null;

  // Create chapter bucket if missing
  if (!chapterMap.has(chapterName)) {
    chapterMap.set(chapterName, {
      chapter: chapterName,
      questionIds: new Set(),
      topics: new Set(),
    });
  }

  const chapterEntry = chapterMap.get(chapterName)!;

  // Add question to the chapter set
  chapterEntry.questionIds.add(row.question_id);

  // Add topic under chapter
  if (topicName) chapterEntry.topics.add(topicName);

  // Build topic map
  if (topicName) {
    const key = `${chapterName}::${topicName}`;
    if (!topicMap.has(key)) {
      topicMap.set(key, {
        topic: topicName,
        chapter: chapterName,
        count: 0,
      });
    }
    topicMap.get(key)!.count++;
  }
});

// Convert maps to arrays
const chapterStatsArr: ChapterStat[] = Array.from(chapterMap.values()).map(
  (c) => ({
    chapter: c.chapter,
    questionCount: c.questionIds.size,
    topicCount: c.topics.size,
  })
);

const topicStatsArr: TopicStat[] = Array.from(topicMap.values());

console.log("🔵 [Analytics] Aggregated chapterStats:", chapterStatsArr);
console.log("🔵 [Analytics] Aggregated topicStats:", topicStatsArr);

setChapterStats(chapterStatsArr);
setTopicStats(topicStatsArr);
setLoading(false);

    };

    // Trigger whenever subject or paper selection changes,
    // and also when subjects array changes (structure detection)
    loadAnalytics();
  }, [selectedPaper, selectedSubject, subjects]);

  /* ------------------------------------------------------------------
   * 7️⃣ OPEN TOPIC DRAWER
   * ------------------------------------------------------------------ */
  const openTopicDrawer = async (topic: string) => {
    console.log("🔵 [Analytics] Opening topic drawer for:", topic);
    setDrawerTopic(topic);
    setDrawerOpen(true);

    const { data, error } = await supabase
      .from("exam_topic_index")
      .select("*")
      .contains("topics", [topic]);

    if (error) {
      console.error("🔴 [Analytics] Error loading questions for topic:", error.message);
      setDrawerQuestions([]);
      return;
    }

    setDrawerQuestions(data || []);
  };

  /* ------------------------------------------------------------------
   * 8️⃣ UI
   * ------------------------------------------------------------------ */
  const hasSubjects = subjects.length > 0;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold flex items-center gap-2">
        <BarChart3 className="h-5 w-5" />
        Exam Analytics Dashboard
      </h1>

      {/* -------------------- FILTERS -------------------- */}
      <div className="grid grid-cols-5 gap-3 p-3 border rounded-md bg-muted/20">
        {/* Course */}
        <div>
          <label className="text-xs">Course</label>
          <Select
            value={selectedCourse}
            onValueChange={(val) => {
              setSelectedCourse(val);
              setSelectedLevel("");
              setSelectedGroup("");
              setSelectedPaper("");
              setSelectedSubject("");
              setLevels([]);
              setGroups([]);
              setPapers([]);
              setSubjects([]);
              setChapterStats([]);
              setTopicStats([]);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select Course" />
            </SelectTrigger>
            <SelectContent>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Level (if exists) */}
        <div>
          <label className="text-xs">Level</label>
          <Select
            value={selectedLevel}
            onValueChange={(val) => {
              setSelectedLevel(val);
              setSelectedGroup("");
              setSelectedPaper("");
              setSelectedSubject("");
              setGroups([]);
              setPapers([]);
              setSubjects([]);
              setChapterStats([]);
              setTopicStats([]);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select Level" />
            </SelectTrigger>
            <SelectContent>
              {levels.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Group (if exists) */}
        <div>
          <label className="text-xs">Group</label>
          <Select
            value={selectedGroup}
            onValueChange={(val) => {
              setSelectedGroup(val);
              setSelectedPaper("");
              setSelectedSubject("");
              setPapers([]);
              setSubjects([]);
              setChapterStats([]);
              setTopicStats([]);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select Group" />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g) => (
                <SelectItem key={g.id} value={g.id}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Paper (always shown once group exists) */}
        <div>
          <label className="text-xs">Paper</label>
          <Select
            value={selectedPaper}
            onValueChange={(val) => {
              setSelectedPaper(val);
              setSelectedSubject("");
              setSubjects([]);
              setChapterStats([]);
              setTopicStats([]);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Select Paper" />
            </SelectTrigger>
            <SelectContent>
              {papers.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Subject: only show if subjects actually exist for this paper */}
        {hasSubjects && (
          <div>
            <label className="text-xs">Subject</label>
            <Select
              value={selectedSubject}
              onValueChange={(val) => {
                setSelectedSubject(val);
                setChapterStats([]);
                setTopicStats([]);
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select Subject" />
              </SelectTrigger>
              <SelectContent>
                {subjects.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* -------------------- ANALYTICS BODY -------------------- */}
      {loading ? (
        <div className="flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading analytics…
        </div>
      ) : chapterStats.length === 0 ? (
        <div className="text-xs text-muted-foreground">
          Select a course → level → group → paper{" "}
          {hasSubjects && "→ subject"} to see exam analytics.
        </div>
      ) : (
        <>
          {/* Chapter cards */}
          <div className="grid grid-cols-3 gap-3">
            {chapterStats.map((ch) => (
              <Card
                key={ch.chapter}
                className="cursor-pointer hover:shadow-lg transition"
              >
                <CardHeader>
                  <CardTitle className="text-sm">{ch.chapter}</CardTitle>
                </CardHeader>
                <CardContent className="text-xs space-y-1">
                  <div>Questions: {ch.questionCount}</div>
                  <div>Topics: {ch.topicCount}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Heatmap */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Heatmap (Questions × Chapters)</CardTitle>
            </CardHeader>
            <CardContent>
              <ChapterHeatmap chapters={chapterStats} />
            </CardContent>
          </Card>

          {/* Topic Frequency */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Topic Frequency</CardTitle>
            </CardHeader>
            <CardContent>
              <TopicFrequencyTable
                stats={topicStats}
                onSelectTopicAction={openTopicDrawer}
              />
            </CardContent>
          </Card>

          {/* AI Recommendations */}
          <Card className="mt-4">
            <CardHeader>
              <CardTitle>AI Study Recommendations</CardTitle>
            </CardHeader>
            <CardContent>
              <AIRecommendations stats={chapterStats} />
            </CardContent>
          </Card>
        </>
      )}

      {/* Topic Drawer */}
      <QuestionDrawer
        open={drawerOpen}
        topic={drawerTopic}
        questions={drawerQuestions}
        onCloseAction={() => setDrawerOpen(false)}
      />
    </div>
  );
}
