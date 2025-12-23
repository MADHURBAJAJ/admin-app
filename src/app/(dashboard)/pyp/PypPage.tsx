"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

import UploadTab from "@/modules/pyp/components/UploadTab";
import PapersTab from "@/modules/pyp/components/PapersTab";
import ExtractTab from "@/modules/pyp/components/ExtractTab";
import SplitTab from "@/modules/pyp/components/SplitTab";
import MapTab from "@/modules/pyp/components/MapTab";
import HeatmapTab from "@/modules/pyp/components/HeatmapTab";



const normalize = (rows: any[] = [], key: string) =>
  rows.map((r) => ({ id: r.id as string, name: r[key] as string }));

type SimpleItem = { id: string; name: string };

export default function PypPage() {
  /* ------------------------ State ------------------------ */
  const [courses, setCourses] = useState<SimpleItem[]>([]);
  const [levels, setLevels] = useState<SimpleItem[]>([]);
  const [groups, setGroups] = useState<SimpleItem[]>([]);
  const [papers, setPapers] = useState<SimpleItem[]>([]);
  const [subjects, setSubjects] = useState<SimpleItem[]>([]);

  const [courseId, setCourseId] = useState("");
  const [levelId, setLevelId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [paperId, setPaperId] = useState("");
  const [subjectId, setSubjectId] = useState("");

  const [activeTab, setActiveTab] = useState("papers");

  /* ------------------------ Load Courses ------------------------ */
  useEffect(() => {
    const loadCourses = async () => {
      const { data, error } = await supabase.from("courses").select("*");
      if (error) {
        console.error("Error loading courses:", error.message);
        return;
      }
      setCourses(normalize(data || [], "course_name"));
    };
    loadCourses();
  }, []);

  /* ------------------------ Hierarchy Change Handlers ------------------------ */
  const handleCourseChange = async (cid: string) => {
    setCourseId(cid);
    setLevelId("");
    setGroupId("");
    setPaperId("");
    setSubjectId("");
    setLevels([]);
    setGroups([]);
    setPapers([]);
    setSubjects([]);

    const res = await fetch(`/api/pypHierarchy?course_id=${cid}`);
    const json = await res.json();
    setLevels(normalize(json.levels || [], "name"));
  };

  const handleLevelChange = async (lid: string) => {
    setLevelId(lid);
    setGroupId("");
    setPaperId("");
    setSubjectId("");
    setGroups([]);
    setPapers([]);
    setSubjects([]);

    const res = await fetch(
      `/api/pypHierarchy?course_id=${courseId}&level_id=${lid}`
    );
    const json = await res.json();
    setGroups(normalize(json.groups || [], "name"));
  };

  const handleGroupChange = async (gid: string) => {
    setGroupId(gid);
    setPaperId("");
    setSubjectId("");
    setPapers([]);
    setSubjects([]);

    const res = await fetch(
      `/api/pypHierarchy?course_id=${courseId}&level_id=${levelId}&group_id=${gid}`
    );
    const json = await res.json();
    setPapers(normalize(json.papers || [], "name"));
  };

  const handlePaperChange = async (pid: string) => {
    setPaperId(pid);
    setSubjectId("");
    setSubjects([]);

    const res = await fetch(
      `/api/pypHierarchy?course_id=${courseId}&level_id=${levelId}&group_id=${groupId}&paper_id=${pid}`
    );
    const json = await res.json();
    setSubjects(normalize(json.subjects || [], "name"));
  };

  const handleSubjectChange = (sid: string) => {
    setSubjectId(sid);
  };

  /* ------------------------ When user selects a Paper from PapersTab ------------------------ */
  const onSelectPaper = (pid: string) => {
    setPaperId(pid);
    setActiveTab("split"); // auto-switch to Split tab
  };

  const onMapPaper = (pid: string) => {
  setPaperId(pid);
  setActiveTab("map"); // automatically switch to Map tab
};

const validateHierarchy = () => {
  if (!courseId) return alert("Course required"), false;
  if (levels.length > 0 && !levelId) return alert("Level required"), false;
  if (groups.length > 0 && !groupId) return alert("Group required"), false;

  const hasPaper = papers.length > 0;
  const hasSubject = subjects.length > 0;

  if (hasPaper && hasSubject && !paperId && !subjectId)
    return alert("Select Paper OR Subject"), false;

  if (hasPaper && !paperId && !hasSubject)
    return alert("Paper required"), false;

  if (hasSubject && !subjectId && !hasPaper)
    return alert("Subject required"), false;

  return true;
};

  /* ------------------------ Shared Props for All Tabs ------------------------ */
  const sharedProps = {
    courses,
    levels,
    groups,
    papers,
    subjects,
    courseId,
    levelId,
    groupId,
    paperId,
    subjectId,

    /* New names (used in PapersTab) */
    onCourseChangeAction: handleCourseChange,
    onLevelChangeAction: handleLevelChange,
    onGroupChangeAction: handleGroupChange,
    onPaperChangeAction: handlePaperChange,
    onSubjectChangeAction: handleSubjectChange,
    
    onSelectPaperAction: onSelectPaper,
     onMapPaperAction: onMapPaper,


        /* Old names (used in UploadTab, ExtractTab, MapTab, HeatmapTab) */
    onCourseChange: handleCourseChange,
    onLevelChange: handleLevelChange,
    onGroupChange: handleGroupChange,
    onPaperChange: handlePaperChange,
    onSubjectChange: handleSubjectChange,

     // 🔥 REQUIRED by UploadTab, ExtractTab, MapTab, HeatmapTab
        validateHierarchy,
        validateHierarchyAction: validateHierarchy,
  };

  /* ------------------------ UI ------------------------ */
  return (
    <div className="p-6 space-y-6">
      <h1 className="text-3xl font-bold">📚 Past Year Papers Dashboard</h1>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid grid-cols-6">
          <TabsTrigger value="upload">Upload</TabsTrigger>
          <TabsTrigger value="papers">Papers</TabsTrigger>
          <TabsTrigger value="extract">Extract</TabsTrigger>
          <TabsTrigger value="split">Split</TabsTrigger>
          <TabsTrigger value="map">Map</TabsTrigger>
          <TabsTrigger value="heatmap">Heatmap</TabsTrigger>
        </TabsList>

        <TabsContent value="upload">
          <UploadTab {...sharedProps} />
        </TabsContent>

        <TabsContent value="papers">
          <PapersTab {...sharedProps} />
        </TabsContent>

        <TabsContent value="extract">
          <ExtractTab {...sharedProps} />
        </TabsContent>

        <TabsContent value="split">
          {paperId ? (
            <SplitTab paperId={paperId} />
          ) : (
            <div className="text-xs text-muted-foreground p-4">
              Select a paper from the Papers tab to split it.
            </div>
          )}
        </TabsContent>

        <TabsContent value="map">
         {paperId ? (
          <MapTab paperId={paperId} subjectId={subjectId} />
             ) : (
            <div className="text-muted-foreground text-xs p-4">
              Select a paper to start mapping.
            </div>
            )}
        </TabsContent>


        <TabsContent value="heatmap">
          <HeatmapTab {...sharedProps} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
