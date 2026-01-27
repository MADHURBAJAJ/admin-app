"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

type CourseRow = {
  id: string;
  course_name: string;
};

type LevelRow = {
  id: string;
  level_name: string;
  has_groups: boolean;
  has_papers: boolean;
  has_subjects: boolean;
};

type GroupRow = {
  id: string;
  group_name: string;
};

type PaperRow = {
  id: string;
  paper_title: string | null;
  paper_number: string | null;
};

type SubjectRow = {
  id: string;
  subject_name: string;
};

export default function ChapterSelectionSheet() {
  const router = useRouter();

  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [levels, setLevels] = useState<LevelRow[]>([]);
  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [papers, setPapers] = useState<PaperRow[]>([]);
  const [subjects, setSubjects] = useState<SubjectRow[]>([]);

  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [selectedLevelId, setSelectedLevelId] = useState<string>("");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [selectedPaperId, setSelectedPaperId] = useState<string>("");
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");

  const [currentLevelFlags, setCurrentLevelFlags] = useState<{
    has_groups: boolean;
    has_papers: boolean;
    has_subjects: boolean;
  } | null>(null);

  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(true);

  /* -------------------------------------------------
     Load courses on mount
  --------------------------------------------------- */
  useEffect(() => {
    const loadCourses = async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, course_name")
        .order("course_name", { ascending: true });

      if (error) {
        console.error("Error loading courses:", error);
        return;
      }
      setCourses(data || []);
    };

    loadCourses();
  }, []);

  /* -------------------------------------------------
     Load levels when course changes
  --------------------------------------------------- */
  const handleCourseChange = async (courseId: string) => {
    setSelectedCourseId(courseId);
    setSelectedLevelId("");
    setSelectedGroupId("");
    setSelectedPaperId("");
    setSelectedSubjectId("");
    setLevels([]);
    setGroups([]);
    setPapers([]);
    setSubjects([]);
    setCurrentLevelFlags(null);

    if (!courseId) return;

    const { data, error } = await supabase
      .from("levels")
      .select("id, level_name, has_groups, has_papers, has_subjects")
      .eq("course_id", courseId)
      .order("level_order", { ascending: true });

    if (error) {
      console.error("Error loading levels:", error);
      return;
    }

    setLevels(data || []);
  };

  /* -------------------------------------------------
     Load flags + groups/papers/subjects when level changes
  --------------------------------------------------- */
  const handleLevelChange = async (levelId: string) => {
    setSelectedLevelId(levelId);
    setSelectedGroupId("");
    setSelectedPaperId("");
    setSelectedSubjectId("");
    setGroups([]);
    setPapers([]);
    setSubjects([]);

    const level = levels.find((l) => l.id === levelId) || null;
    if (!level) {
      setCurrentLevelFlags(null);
      return;
    }

    const flags = {
      has_groups: !!level.has_groups,
      has_papers: !!level.has_papers,
      has_subjects: !!level.has_subjects,
    };
    setCurrentLevelFlags(flags);

    // Load groups if required
    if (flags.has_groups) {
      const { data, error } = await supabase
        .from("groups")
        .select("id, group_name")
        .eq("level_id", levelId)
        .order("group_name", { ascending: true });

      if (error) {
        console.error("Error loading groups:", error);
      } else {
        setGroups(data || []);
      }
    }

    // Load papers if level has papers (even without groups)
    if (flags.has_papers) {
      const { data, error } = await supabase
        .from("papers")
        .select("id, paper_title, paper_number")
        .eq("level_id", levelId)
        .order("paper_number", { ascending: true });

      if (error) {
        console.error("Error loading papers:", error);
      } else {
        setPapers(data || []);
      }
    }

    // If pure subject-level (no papers), fetch subjects directly
    if (flags.has_subjects && !flags.has_papers) {
      const { data, error } = await supabase
        .from("subjects")
        .select("id, subject_name")
        .eq("level_id", levelId)
        .order("subject_name", { ascending: true });

      if (error) {
        console.error("Error loading subjects:", error);
      } else {
        setSubjects(data || []);
      }
    }
  };

  /* -------------------------------------------------
     Group change → may further filter papers/subjects
  --------------------------------------------------- */
  const handleGroupChange = async (groupId: string) => {
    setSelectedGroupId(groupId);
    setSelectedPaperId("");
    setSelectedSubjectId("");

    if (!selectedLevelId) return;

    // If papers exist under groups, refetch
    if (currentLevelFlags?.has_papers) {
      const query = supabase
        .from("papers")
        .select("id, paper_title, paper_number")
        .eq("level_id", selectedLevelId);

      if (groupId) query.eq("group_id", groupId);

      const { data, error } = await query.order("paper_number", {
        ascending: true,
      });

      if (error) {
        console.error("Error loading papers by group:", error);
      } else {
        setPapers(data || []);
      }
    }

    // If subjects are directly under group
    if (currentLevelFlags?.has_subjects && !currentLevelFlags?.has_papers) {
      const query = supabase
        .from("subjects")
        .select("id, subject_name")
        .eq("level_id", selectedLevelId);

      if (groupId) query.eq("group_id", groupId);

      const { data, error } = await query.order("subject_name", {
        ascending: true,
      });

      if (error) {
        console.error("Error loading subjects by group:", error);
      } else {
        setSubjects(data || []);
      }
    }
  };

  /* -------------------------------------------------
     Paper change → optionally filter subjects under that paper
  --------------------------------------------------- */
  const handlePaperChange = async (paperId: string) => {
    setSelectedPaperId(paperId);
    setSelectedSubjectId("");

    if (!selectedLevelId || !currentLevelFlags?.has_subjects) return;

    // If subjects are attached to a paper, filter by paper
    const query = supabase
      .from("subjects")
      .select("id, subject_name")
      .eq("level_id", selectedLevelId);

    if (selectedGroupId) query.eq("group_id", selectedGroupId);
    if (paperId) query.eq("paper_id", paperId);

    const { data, error } = await query.order("subject_name", {
      ascending: true,
    });

    if (error) {
      console.error("Error loading subjects by paper:", error);
    } else {
      setSubjects(data || []);
    }
  };

  /* -------------------------------------------------
     Continue → navigate to chapters list
  --------------------------------------------------- */
  const canContinue =
    !!selectedLevelId && (!!selectedPaperId || !!selectedSubjectId);

  const handleContinue = async () => {
    if (!canContinue) return;
    setLoading(true);

    try {
      if (selectedSubjectId) {
        router.push(`/chapters?subject_id=${selectedSubjectId}`);
      } else if (selectedPaperId) {
        router.push(`/chapters?paper_id=${selectedPaperId}`);
      }
    } finally {
      setLoading(false);
    }
  };

  /* -------------------------------------------------
     RENDER
  --------------------------------------------------- */
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) {
          // If user closes the sheet, navigate to Subjects (safe fallback)
          try {
            router.push("/subjects");
          } catch {}
        }
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Select structure to manage chapters</SheetTitle>
          <SheetDescription>
            You opened Chapters from the dashboard.  
            First choose the exact Course → Level → (Group) → Paper / Subject.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-4">
          {/* Course */}
          <div className="space-y-1">
            <div className="text-sm font-medium">Course</div>
            <Select
              value={selectedCourseId}
              onValueChange={handleCourseChange}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select course" />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.course_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Level */}
          <div className="space-y-1">
            <div className="text-sm font-medium">Level</div>
            <Select
              value={selectedLevelId}
              onValueChange={handleLevelChange}
              disabled={!selectedCourseId || !levels.length}
            >
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    selectedCourseId ? "Select level" : "Select course first"
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {levels.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.level_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {currentLevelFlags && (
              <p className="text-xs text-gray-500">
                This level supports:{" "}
                {[
                  currentLevelFlags.has_groups && "Groups",
                  currentLevelFlags.has_papers && "Papers",
                  currentLevelFlags.has_subjects && "Subjects",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
          </div>

          {/* Group (optional) */}
          {currentLevelFlags?.has_groups && (
            <div className="space-y-1">
              <div className="text-sm font-medium">Group (optional)</div>
              <Select
                value={selectedGroupId}
                onValueChange={handleGroupChange}
                disabled={!selectedLevelId || !groups.length}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      groups.length
                        ? "Select group (optional)"
                        : "No groups found"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((g) => (
                    <SelectItem key={g.id} value={g.id}>
                      {g.group_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Paper */}
          {currentLevelFlags?.has_papers && (
            <div className="space-y-1">
              <div className="text-sm font-medium">Paper</div>
              <Select
                value={selectedPaperId}
                onValueChange={handlePaperChange}
                disabled={!selectedLevelId || !papers.length}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      papers.length
                        ? "Select paper"
                        : "No papers found for this level"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {papers.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.paper_number
                        ? `${p.paper_number} – ${p.paper_title ?? ""}`
                        : p.paper_title ?? "Untitled paper"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Subject */}
          {currentLevelFlags?.has_subjects && (
            <div className="space-y-1">
              <div className="text-sm font-medium">
                Subject
                {currentLevelFlags.has_papers && " (optional if paper selected)"}
              </div>
              <Select
                value={selectedSubjectId}
                onValueChange={setSelectedSubjectId}
                disabled={!selectedLevelId || !subjects.length}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      subjects.length
                        ? "Select subject"
                        : "No subjects found for this selection"
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {subjects.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.subject_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-8 flex justify-between items-center border-t pt-4">
          <p className="text-xs text-gray-500 max-w-[60%]">
            You must pick at least a <b>Paper</b> or a <b>Subject</b> to
            continue.
          </p>
          <Button
            onClick={handleContinue}
            disabled={!canContinue || loading}
          >
            {loading ? "Opening..." : "Continue to Chapters"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
