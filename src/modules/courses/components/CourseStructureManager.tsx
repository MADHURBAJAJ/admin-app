// src/modules/courses/components/CourseStructureManager.tsx

"use client";

import React, { useEffect, useState } from "react";
import type {
  CourseItem,
  LevelItem,
  CourseSelection,
  CourseLevel,
  LevelFlags,
} from "../types";
import { clearBelowLevel, type BreadcrumbSegment } from "../lib/hierarchyUtils";
import { saveSelectionToStorage } from "../lib/selectionStorage";

import { getCourses } from "../api/getCourses";
import { addCourse } from "../api/addCourse";
import { getLevels } from "../api/getLevels";
import { addLevel } from "../api/addLevel";
import { getGroups } from "../api/getGroups";
import { addGroup } from "../api/addGroup";
import { getPapers } from "../api/getPapers";
import { addPaper } from "../api/addPaper";
import { getSubjects } from "../api/getSubjects";
import { addSubject } from "../api/addSubject";

import CourseSection from "./CourseSection";
import CourseBreadcrumb from "./CourseBreadcrumb";
import AddNewModal from "./AddNewModal";

import { supabase } from "@/lib/supabaseClient";
import EditModal from "./EditModal";
import DeleteConfirmModal from "./DeleteConfirmModal";


const INITIAL_SELECTION: CourseSelection = {
  courseId: null,
  levelId: null,
  groupId: null,
  paperId: null,
  subjectId: null,
  selectedLevelFlags: null,
};

type ModalState =
  | { open: false; level: null }
  | { open: true; level: CourseLevel };

const CourseStructureManager: React.FC = () => {
  const [selection, setSelection] = useState<CourseSelection>(INITIAL_SELECTION);

  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [levels, setLevels] = useState<LevelItem[]>([]);
  const [groups, setGroups] = useState<CourseItem[]>([]);
  const [papers, setPapers] = useState<CourseItem[]>([]);
  const [subjects, setSubjects] = useState<CourseItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState<ModalState>({ open: false, level: null });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Initial load: just load courses for now
  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        const courseList = await getCourses();
        setCourses(courseList);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  function updateSelection(newSel: CourseSelection) {
    setSelection(newSel);
    saveSelectionToStorage(newSel);
    // future: sync to URL here if needed
  }

  // ---------- Select handlers ----------

  async function handleSelectCourse(id: string) {
    setErrorMessage(null);

    const base = clearBelowLevel(selection, "course");
    const newSel: CourseSelection = {
      ...base,
      courseId: id,
    };
    updateSelection(newSel);

    setLevels([]);
    setGroups([]);
    setPapers([]);
    setSubjects([]);

    const lvlList = await getLevels(id);
    setLevels(lvlList);
  }

  async function handleSelectLevel(id: string) {
    setErrorMessage(null);

    const found = levels.find((l) => l.id === id);
    const base = clearBelowLevel(selection, "level");
    const newSel: CourseSelection = {
      ...base,
      levelId: id,
      selectedLevelFlags: found?.flags ?? null,
    };
    updateSelection(newSel);

    setGroups([]);
    setPapers([]);
    setSubjects([]);

    if (found?.flags.has_groups) {
      const gList = await getGroups(id);
      setGroups(gList);
    }
    if (found?.flags.has_papers) {
      const pList = await getPapers(id, null);
      setPapers(pList);
    }
    if (found?.flags.has_subjects) {
      const sList = await getSubjects(id, null, null);
      setSubjects(sList);
    }
  }

  async function handleSelectGroup(id: string) {
    setErrorMessage(null);

    const base = clearBelowLevel(selection, "group");
    const newSel: CourseSelection = { ...base, groupId: id };
    updateSelection(newSel);

    setPapers([]);
    setSubjects([]);

    if (selection.selectedLevelFlags?.has_papers && selection.levelId) {
      const pList = await getPapers(selection.levelId, id);
      setPapers(pList);
    }

    if (selection.selectedLevelFlags?.has_subjects && selection.levelId) {
      const sList = await getSubjects(selection.levelId, id, null);
      setSubjects(sList);
    }
  }

  async function handleSelectPaper(id: string) {
    setErrorMessage(null);

    const base = clearBelowLevel(selection, "paper");
    const newSel: CourseSelection = { ...base, paperId: id };
    updateSelection(newSel);

    setSubjects([]);

    if (selection.selectedLevelFlags?.has_subjects && selection.levelId) {
      const sList = await getSubjects(selection.levelId, selection.groupId, id);
      setSubjects(sList);
    }
  }

  function handleSelectSubject(id: string) {
    setErrorMessage(null);

    const newSel: CourseSelection = { ...selection, subjectId: id };
    updateSelection(newSel);
  }

  // ---------- Add New handlers ----------

  function openAddModal(level: CourseLevel) {
    setModal({ open: true, level });
  }

  function closeAddModal() {
    setModal({ open: false, level: null });
  }

  async function handleSaveNew(payload: { name: string; flags?: LevelFlags }) {
    if (!modal.open || !modal.level) return;

    const level = modal.level;
    const name = payload.name.trim();

    if (!name) return;

    if (level === "course") {
      const created = await addCourse(name);
      setCourses((prev) => [...prev, created]);
      await handleSelectCourse(created.id);
      return;
    }

    if (level === "level") {
      if (!selection.courseId) {
        console.warn("[CourseStructure] Cannot create level without course");
        return;
      }
      const flags = payload.flags ?? {
        has_groups: false,
        has_papers: false,
        has_subjects: false,
      };
      const created = await addLevel(selection.courseId, name, flags);
      setLevels((prev) => [...prev, created]);
      await handleSelectLevel(created.id);
      return;
    }

    if (level === "group") {
      if (!selection.levelId) {
        console.warn("[CourseStructure] Cannot create group without level");
        return;
      }
      const created = await addGroup(selection.levelId, name);
      setGroups((prev) => [...prev, created]);
      await handleSelectGroup(created.id);
      return;
    }

    if (level === "paper") {
      if (!selection.levelId) {
        console.warn("[CourseStructure] Cannot create paper without level");
        return;
      }
      const created = await addPaper(selection.levelId, selection.groupId, name);
      setPapers((prev) => [...prev, created]);
      await handleSelectPaper(created.id);
      return;
    }

    if (level === "subject") {
      if (!selection.levelId) {
        console.warn("[CourseStructure] Cannot create subject without level");
        return;
      }
      const created = await addSubject(
        selection.levelId,
        selection.groupId,
        selection.paperId,
        name
      );
      setSubjects((prev) => [...prev, created]);
      handleSelectSubject(created.id);
      return;
    }
  }

    const [editState, setEditState] = useState<{
    open: boolean;
    level: CourseLevel | null;
    id: string | null;
    currentName: string;
  }>({ open: false, level: null, id: null, currentName: "" });

  const [deleteState, setDeleteState] = useState<{
    open: boolean;
    level: CourseLevel | null;
    id: string | null;
    name: string;
  }>({ open: false, level: null, id: null, name: "" });

    function openEdit(level: CourseLevel, id: string, currentName: string) {
    setEditState({ open: true, level, id, currentName });
  }

  function closeEdit() {
    setEditState({ open: false, level: null, id: null, currentName: "" });
  }

  function openDelete(level: CourseLevel, id: string, name: string) {
    setDeleteState({ open: true, level, id, name });
  }

  function closeDelete() {
    setDeleteState({ open: false, level: null, id: null, name: "" });
  }

    async function handleSaveEdit(name: string) {
    if (!editState.level || !editState.id) return;

    const level = editState.level;
    const id = editState.id;

    if (level === "course") {
      const { error } = await supabase
        .from("courses")
        .update({ course_name: name })
        .eq("id", id);
      if (!error) {
        setCourses((prev) =>
          prev.map((c) => (c.id === id ? { ...c, name } : c))
        );
      }
    }

    if (level === "level") {
      const { error } = await supabase
        .from("levels")
        .update({ level_name: name })
        .eq("id", id);
      if (!error) {
        setLevels((prev) =>
          prev.map((l) => (l.id === id ? { ...l, name } : l))
        );
      }
    }

    if (level === "group") {
      const { error } = await supabase
        .from("groups")
        .update({ group_name: name })
        .eq("id", id);
      if (!error) {
        setGroups((prev) =>
          prev.map((g) => (g.id === id ? { ...g, name } : g))
        );
      }
    }

    if (level === "paper") {
      // name here is the combined string "Paper 1 - Advanced Accounting"
      const { error } = await supabase
        .from("papers")
        .update({ paper_title: name })
        .eq("id", id);
      if (!error) {
        setPapers((prev) =>
          prev.map((p) => (p.id === id ? { ...p, name } : p))
        );
      }
    }

    if (level === "subject") {
      const { error } = await supabase
        .from("subjects")
        .update({ subject_name: name })
        .eq("id", id);
      if (!error) {
        setSubjects((prev) =>
          prev.map((s) => (s.id === id ? { ...s, name } : s))
        );
      }
    }
  }

    async function canDelete(level: CourseLevel, id: string): Promise<boolean> {
    if (level === "course") {
      const { data } = await supabase
        .from("levels")
        .select("id")
        .eq("course_id", id)
        .limit(1);
      return !data || data.length === 0;
    }

    if (level === "level") {
      const [groupsRes, papersRes, subjectsRes] = await Promise.all([
        supabase.from("groups").select("id").eq("level_id", id).limit(1),
        supabase.from("papers").select("id").eq("level_id", id).limit(1),
        supabase.from("subjects").select("id").eq("level_id", id).limit(1),
      ]);
      const hasChildren =
        (groupsRes.data && groupsRes.data.length > 0) ||
        (papersRes.data && papersRes.data.length > 0) ||
        (subjectsRes.data && subjectsRes.data.length > 0);
      return !hasChildren;
    }

    if (level === "group") {
      const [papersRes, subjectsRes] = await Promise.all([
        supabase.from("papers").select("id").eq("group_id", id).limit(1),
        supabase.from("subjects").select("id").eq("group_id", id).limit(1),
      ]);
      const hasChildren =
        (papersRes.data && papersRes.data.length > 0) ||
        (subjectsRes.data && subjectsRes.data.length > 0);
      return !hasChildren;
    }

    if (level === "paper") {
      const { data } = await supabase
        .from("subjects")
        .select("id")
        .eq("paper_id", id)
        .limit(1);
      return !data || data.length === 0;
    }

    if (level === "subject") {
      // subject has no children in your schema
      return true;
    }

    return false;
  }

    async function handleConfirmDelete() {
    if (!deleteState.level || !deleteState.id) return;

    const level = deleteState.level;
    const id = deleteState.id;

    const allowed = await canDelete(level, id);
    if (!allowed) {
      setErrorMessage(
        "Cannot delete because this item has dependent data (children). Please delete children first."
      );
      closeDelete();
      return;
    }

    if (level === "course") {
      await supabase.from("courses").delete().eq("id", id);
      setCourses((prev) => prev.filter((c) => c.id !== id));
    }

    if (level === "level") {
      await supabase.from("levels").delete().eq("id", id);
      setLevels((prev) => prev.filter((l) => l.id !== id));
    }

    if (level === "group") {
      await supabase.from("groups").delete().eq("id", id);
      setGroups((prev) => prev.filter((g) => g.id !== id));
    }

    if (level === "paper") {
      await supabase.from("papers").delete().eq("id", id);
      setPapers((prev) => prev.filter((p) => p.id !== id));
    }

    if (level === "subject") {
      await supabase.from("subjects").delete().eq("id", id);
      setSubjects((prev) => prev.filter((s) => s.id !== id));
    }

    closeDelete();
  }


  // ---------- Breadcrumb ----------

  function buildBreadcrumb(): BreadcrumbSegment[] {
    const segments: BreadcrumbSegment[] = [];

    if (selection.courseId) {
      const c = courses.find((x) => x.id === selection.courseId);
      if (c) segments.push({ level: "course", id: c.id, label: c.name });
    }
    if (selection.levelId) {
      const l = levels.find((x) => x.id === selection.levelId);
      if (l) segments.push({ level: "level", id: l.id, label: l.name });
    }
    if (selection.groupId) {
      const g = groups.find((x) => x.id === selection.groupId);
      if (g) segments.push({ level: "group", id: g.id, label: g.name });
    }
    if (selection.paperId) {
      const p = papers.find((x) => x.id === selection.paperId);
      if (p) segments.push({ level: "paper", id: p.id, label: p.name });
    }
    if (selection.subjectId) {
      const s = subjects.find((x) => x.id === selection.subjectId);
      if (s) segments.push({ level: "subject", id: s.id, label: s.name });
    }

    return segments;
  }

  function handleBreadcrumbClick(level: CourseLevel) {
    const cleared = clearBelowLevel(selection, level);
    updateSelection(cleared);

    if (level === "course") {
      setLevels([]);
      setGroups([]);
      setPapers([]);
      setSubjects([]);
      if (cleared.courseId) {
        void (async () => {
          const lvlList = await getLevels(cleared.courseId!);
          setLevels(lvlList);
        })();
      }
    } else if (level === "level") {
      setGroups([]);
      setPapers([]);
      setSubjects([]);
      if (cleared.levelId) {
        const lvlMeta = levels.find((l) => l.id === cleared.levelId);
        const flags = lvlMeta?.flags ?? null;
        const newSel: CourseSelection = {
          ...cleared,
          selectedLevelFlags: flags,
        };
        updateSelection(newSel);

        void (async () => {
          if (flags?.has_groups) {
            const gList = await getGroups(cleared.levelId!);
            setGroups(gList);
          }
          if (flags?.has_papers) {
            const pList = await getPapers(cleared.levelId!, null);
            setPapers(pList);
          }
          if (flags?.has_subjects) {
            const sList = await getSubjects(cleared.levelId!, null, null);
            setSubjects(sList);
          }
        })();
      }
    } else if (level === "group") {
      setPapers([]);
      setSubjects([]);
      if (cleared.groupId && selection.selectedLevelFlags && selection.levelId) {
        void (async () => {
          if (selection.selectedLevelFlags?.has_papers) {
            const pList = await getPapers(selection.levelId!, cleared.groupId!);
            setPapers(pList);
          }
          if (selection.selectedLevelFlags?.has_subjects) {
            const sList = await getSubjects(selection.levelId!, cleared.groupId!, null);
            setSubjects(sList);
          }
        })();
      }
    } else if (level === "paper") {
      setSubjects([]);
      if (cleared.paperId && selection.selectedLevelFlags && selection.levelId) {
        void (async () => {
          if (selection.selectedLevelFlags?.has_subjects) {
            const sList = await getSubjects(
              selection.levelId!,
              cleared.groupId,
              cleared.paperId
            );
            setSubjects(sList);
          }
        })();
      }
    }
  }

  const breadcrumb = buildBreadcrumb();

  // ---------- Validation for "Continue" ----------

  function canContinue(): boolean {
  if (!selection.courseId || !selection.levelId) return false;
  const flags = selection.selectedLevelFlags;
  if (!flags) return false;

  // 🚫 New rule: at least one of has_papers or has_subjects must be true
  if (!flags.has_papers && !flags.has_subjects) {
    return false;
  }

  const hasAnyPaper = papers.length > 0;
  const hasAnySubject = subjects.length > 0;

  if (flags.has_papers && flags.has_subjects) {
    return hasAnyPaper || hasAnySubject;
  }

  if (flags.has_papers) return hasAnyPaper;
  if (flags.has_subjects) return hasAnySubject;

  return false;
}


  function handleContinue(target: "chapters" | "pyp" | "content" | "analytics") {
    if (!canContinue()) {
      setErrorMessage(
        "This level is configured to have papers and/or subjects, but none exist yet. Please add at least one paper or subject."
      );
      return;
    }

    setErrorMessage(null);

    // Later you can use router.push with query params here
    console.log("[Continue]", target, selection);
  }

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">Course Structure</h1>

      {breadcrumb.length > 0 && (
        <CourseBreadcrumb
          segments={breadcrumb}
          onClickSegment={handleBreadcrumbClick}
        />
      )}

      {loading && (
        <div className="mb-3 text-sm text-gray-500">Loading...</div>
      )}

      {errorMessage && (
        <div className="mb-3 text-sm text-red-600">{errorMessage}</div>
      )}

     <CourseSection
  title="Courses"
  items={courses}
  selectedId={selection.courseId}
  onSelect={handleSelectCourse}
  addLabel="Add New Course"
  onAddNew={() => openAddModal("course")}
  visible={true}
  onEditItem={(id) => {
    const c = courses.find((x) => x.id === id);
    if (c) openEdit("course", id, c.name);
  }}
  onDeleteItem={(id) => {
    const c = courses.find((x) => x.id === id);
    if (c) openDelete("course", id, c.name);
  }}
/>

<CourseSection
  title="Levels"
  items={levels.map((l) => ({ id: l.id, name: l.name }))}
  selectedId={selection.levelId}
  onSelect={handleSelectLevel}
  addLabel="Add New Level"
  onAddNew={() => openAddModal("level")}
  visible={!!selection.courseId}
  onEditItem={(id) => {
    const l = levels.find((x) => x.id === id);
    if (l) openEdit("level", id, l.name);
  }}
  onDeleteItem={(id) => {
    const l = levels.find((x) => x.id === id);
    if (l) openDelete("level", id, l.name);
  }}
/>

<CourseSection
  title="Groups"
  items={groups}
  selectedId={selection.groupId}
  onSelect={handleSelectGroup}
  addLabel="Add New Group"
  onAddNew={() => openAddModal("group")}
  visible={!!selection.levelId && !!selection.selectedLevelFlags?.has_groups}
  onEditItem={(id) => {
    const g = groups.find((x) => x.id === id);
    if (g) openEdit("group", id, g.name);
  }}
  onDeleteItem={(id) => {
    const g = groups.find((x) => x.id === id);
    if (g) openDelete("group", id, g.name);
  }}
/>

<CourseSection
  title="Papers"
  items={papers}
  selectedId={selection.paperId}
  onSelect={handleSelectPaper}
  addLabel="Add New Paper"
  onAddNew={() => openAddModal("paper")}
  visible={!!selection.levelId && !!selection.selectedLevelFlags?.has_papers}
  onEditItem={(id) => {
    const p = papers.find((x) => x.id === id);
    if (p) openEdit("paper", id, p.name);
  }}
  onDeleteItem={(id) => {
    const p = papers.find((x) => x.id === id);
    if (p) openDelete("paper", id, p.name);
  }}
/>

<CourseSection
  title="Subjects"
  items={subjects}
  selectedId={selection.subjectId}
  onSelect={handleSelectSubject}
  addLabel="Add New Subject"
  onAddNew={() => openAddModal("subject")}
  visible={!!selection.levelId && !!selection.selectedLevelFlags?.has_subjects}
  onEditItem={(id) => {
    const s = subjects.find((x) => x.id === id);
    if (s) openEdit("subject", id, s.name);
  }}
  onDeleteItem={(id) => {
    const s = subjects.find((x) => x.id === id);
    if (s) openDelete("subject", id, s.name);
  }}
/>


      {selection.levelId && (
        <div className="mt-6 border-t pt-4">
          <h2 className="text-base font-semibold mb-2">Continue to module</h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="px-3 py-1 text-sm rounded border bg-white hover:bg-gray-50"
              onClick={() => handleContinue("chapters")}
            >
              Chapters
            </button>
            <button
              type="button"
              className="px-3 py-1 text-sm rounded border bg-white hover:bg-gray-50"
              onClick={() => handleContinue("pyp")}
            >
              PYP
            </button>
            <button
              type="button"
              className="px-3 py-1 text-sm rounded border bg-white hover:bg-gray-50"
              onClick={() => handleContinue("content")}
            >
              Content
            </button>
            <button
              type="button"
              className="px-3 py-1 text-sm rounded border bg-white hover:bg-gray-50"
              onClick={() => handleContinue("analytics")}
            >
              Analytics
            </button>
          </div>
        </div>
      )}

      <AddNewModal
        open={modal.open}
        level={modal.level}
        title={
          modal.open && modal.level
            ? `Add New ${modal.level.charAt(0).toUpperCase() + modal.level.slice(1)}`
            : ""
        }
        onClose={closeAddModal}
        onSave={handleSaveNew}
      />
            <EditModal
        open={editState.open}
        title={
          editState.level
            ? `Edit ${editState.level.charAt(0).toUpperCase() + editState.level.slice(1)}`
            : "Edit"
        }
        initialName={editState.currentName}
        onClose={closeEdit}
        onSave={handleSaveEdit}
      />

      <DeleteConfirmModal
        open={deleteState.open}
        title="Confirm Delete"
        message={`Are you sure you want to delete "${deleteState.name}"? This action cannot be undone.`}
        onCancel={closeDelete}
        onConfirm={handleConfirmDelete}
      />

    </div>
  );
};

export default CourseStructureManager;
