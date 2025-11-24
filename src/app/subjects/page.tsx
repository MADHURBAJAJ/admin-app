"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";

type Course = { id: string; course_name: string };
type Level = {
  id: string;
  level_name: string;
  course_id: string;
  has_groups: boolean;
  has_papers: boolean;
};
type Group = { id: string; group_name: string; level_id: string };
type Paper = { id: string; paper_title: string; paper_number: string | null; level_id: string; group_id: string | null };
type Subject = { id: string; subject_name: string; level_id: string; group_id: string | null; paper_id: string | null };

export default function SubjectsPage() {
  const router = useRouter();
  const search = useSearchParams();
  const preCourse = search.get("course") || "";
  const preLevel = search.get("level") || "";

  const [courses, setCourses] = useState<Course[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>("");
  const [selectedLevelId, setSelectedLevelId] = useState<string>("");

  const selectedCourse = useMemo(() => courses.find(c => c.id === selectedCourseId) || null, [courses, selectedCourseId]);
  const selectedLevel = useMemo(() => levels.find(l => l.id === selectedLevelId) || null, [levels, selectedLevelId]);

  // Load courses
  useEffect(() => { (async () => {
    const { data } = await supabase.from("courses").select("id, course_name").order("course_name");
    if (data) setCourses(data as Course[]);
  })(); }, []);

  // Load levels when course changes
  useEffect(() => { (async () => {
    if (!selectedCourseId) return setLevels([]);
    const { data } = await supabase
      .from("levels")
      .select("*")
      .eq("course_id", selectedCourseId)
      .order("level_name");
    setLevels((data || []) as Level[]);
  })(); }, [selectedCourseId]);

  // Preselect from URL
  useEffect(() => {
    if (preCourse && courses.length && !selectedCourseId) setSelectedCourseId(preCourse);
  }, [courses, preCourse, selectedCourseId]);

  useEffect(() => {
    if (preLevel && levels.length && !selectedLevelId) setSelectedLevelId(preLevel);
  }, [levels, preLevel, selectedLevelId]);

  return (
    <main className="min-h-screen bg-gray-50 p-4 flex flex-col items-center">
      <div className="w-full max-w-6xl">

        {/* Breadcrumb */}
        <div className="text-sm text-gray-600 mb-3">
          <span onClick={() => router.push("/courses")} className="cursor-pointer text-blue-600 hover:underline">🏠 Courses</span>
          {" "}→{" "}
          <span
            onClick={() => router.push(`/levels?course=${selectedCourseId || ""}`)}
            className={`cursor-pointer ${selectedCourseId ? "text-blue-600 hover:underline" : "text-gray-400 pointer-events-none"}`}
          >
            Levels
          </span>
          {selectedCourse && selectedLevel && (
            <> → <span className="text-gray-800 font-medium">{selectedCourse.course_name} / {selectedLevel.level_name}</span></>
          )}
        </div>

        <h1 className="text-2xl font-bold text-gray-800 mb-4">📘 Manage Subjects</h1>

        {/* Fixed selectors */}
        <div className="bg-white p-4 rounded-xl shadow mb-6 flex flex-wrap gap-4">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-sm font-semibold text-gray-700 mb-1">Course</label>
            <select
              className="w-full p-2 border border-gray-300 rounded-lg"
              value={selectedCourseId}
              onChange={(e) => { setSelectedCourseId(e.target.value); setSelectedLevelId(""); }}
            >
              <option value="">-- Choose Course --</option>
              {courses.map(c => <option key={c.id} value={c.id}>{c.course_name}</option>)}
            </select>
          </div>

          <div className="flex-1 min-w-[220px]">
            <label className="block text-sm font-semibold text-gray-700 mb-1">Level</label>
            <select
              className="w-full p-2 border border-gray-300 rounded-lg"
              value={selectedLevelId}
              onChange={(e) => setSelectedLevelId(e.target.value)}
              disabled={!selectedCourseId}
            >
              <option value="">-- Choose Level --</option>
              {levels.map(l => <option key={l.id} value={l.id}>{l.level_name}</option>)}
            </select>
          </div>
        </div>

        {/* Hierarchy for selected level */}
        {selectedCourse && selectedLevel && (
          <div className="bg-white p-4 rounded-xl shadow">
            <HeaderSummary
              level={selectedLevel}
              onStructureChange={() => handleCourseOrLevelReload(selectedCourseId, selectedLevel.id)}
            />
            <LevelTree level={selectedLevel} />
          </div>
        )}

      </div>
    </main>
  );

  async function handleCourseOrLevelReload(courseId: string, levelId: string) {
    const { data: levels } = await supabase.from("levels").select("*").eq("course_id", courseId);
    if (levels) setLevels(levels as Level[]);
  }
}


/* --- Small summary header showing structure flags --- */
function HeaderSummary({ level, onStructureChange }: { level: Level; onStructureChange: () => Promise<void>; }) {
  const [hasGroups, setHasGroups] = useState(level.has_groups);
  const [hasPapers, setHasPapers] = useState(level.has_papers);
  const [saving, setSaving] = useState(false);

  async function handleToggle(type: "groups" | "papers", value: boolean) {
    if (saving) return;
    setSaving(true);

    if (type === "groups" && !value && hasGroups) {
      const [{ count: gc }, { count: pc }, { count: sc }] = await Promise.all([
        supabase.from("groups").select("*", { count: "exact", head: true }).eq("level_id", level.id),
        supabase.from("papers").select("*", { count: "exact", head: true }).eq("level_id", level.id),
        supabase.from("subjects").select("*", { count: "exact", head: true }).eq("level_id", level.id),
      ]);
      if ((gc ?? 0) > 0 || (pc ?? 0) > 0 || (sc ?? 0) > 0) {
        alert("⚠️ Cannot disable Groups — existing data depends on it.");
        setSaving(false);
        return;
      }
    }

    if (type === "papers" && !value && hasPapers) {
      const [{ count: pc }, { count: sc }] = await Promise.all([
        supabase.from("papers").select("*", { count: "exact", head: true }).eq("level_id", level.id),
        supabase.from("subjects").select("*", { count: "exact", head: true }).eq("level_id", level.id),
      ]);
      if ((pc ?? 0) > 0 || (sc ?? 0) > 0) {
        alert("⚠️ Cannot disable Papers — existing data depends on it.");
        setSaving(false);
        return;
      }
    }

    const payload = {
      has_groups: type === "groups" ? value : hasGroups,
      has_papers: type === "papers" ? value : hasPapers,
    };
    const { error } = await supabase.from("levels").update(payload).eq("id", level.id);
    if (error) alert("Error updating structure: " + error.message);
    else {
      setHasGroups(payload.has_groups);
      setHasPapers(payload.has_papers);
      await onStructureChange();
    }
    setSaving(false);
  }

  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-3">
      <div>
        <h2 className="text-xl font-semibold text-gray-800">{level.level_name}</h2>
        <p className="text-sm text-gray-600">Adjust structure only if no data exists below.</p>
      </div>
      <div className="flex gap-4 mt-2 sm:mt-0">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={hasGroups} onChange={(e) => handleToggle("groups", e.target.checked)} />
          <span>Has Groups</span>
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={hasPapers} onChange={(e) => handleToggle("papers", e.target.checked)} />
          <span>Has Papers</span>
        </label>
      </div>
    </div>
  );
}

/* --- Tree starting at the selected level --- */
function LevelTree({ level }: { level: Level }) {
  const [groups, setGroups] = useState<Group[]>([]);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState<null | "group" | "paper" | "subject">(null);
  const [newName, setNewName] = useState("");

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [level.id]);

  async function load() {
    if (level.has_groups) {
      const { data } = await supabase.from("groups").select("*").eq("level_id", level.id).order("group_name");
      setGroups((data || []) as Group[]);
      setPapers([]); setSubjects([]);
    } else if (level.has_papers) {
      const { data } = await supabase.from("papers").select("*").eq("level_id", level.id).is("group_id", null).order("paper_number");
      setPapers((data || []) as Paper[]);
      setGroups([]); setSubjects([]);
    } else {
      const { data } = await supabase.from("subjects").select("*").eq("level_id", level.id).is("group_id", null).is("paper_id", null).order("subject_name");
      setSubjects((data || []) as Subject[]);
      setGroups([]); setPapers([]);
    }
  }

  function toggle(id: string) { setExpanded(prev => ({ ...prev, [id]: !prev[id] })); }

  async function addItem() {
    const name = newName.trim();
    if (!name) return;
    if (adding === "group") {
      await supabase.from("groups").insert([{ level_id: level.id, group_name: name }]);
    } else if (adding === "paper") {
      const { count } = await supabase.from("papers").select("*", { count: "exact", head: true }).eq("level_id", level.id).is("group_id", null);
      await supabase.from("papers").insert([{ level_id: level.id, group_id: null, paper_title: name, paper_number: `Paper ${((count ?? 0) + 1)}` }]);
    } else if (adding === "subject") {
      await supabase.from("subjects").insert([{ level_id: level.id, group_id: null, paper_id: null, subject_name: name }]);
    }
    setNewName(""); setAdding(null); await load();
  }

  async function rename(table: "groups" | "papers" | "subjects", id: string, label: string) {
    const payload = table === "groups" ? { group_name: label }
      : table === "papers" ? { paper_title: label }
      : { subject_name: label };
    await supabase.from(table).update(payload).eq("id", id);
    await load();
  }

  async function safeDelete(table: "groups" | "papers" | "subjects", id: string) {
    if (table === "groups") {
      const [{ count: pc }, { count: sc }] = await Promise.all([
        supabase.from("papers").select("*", { count: "exact", head: true }).eq("group_id", id),
        supabase.from("subjects").select("*", { count: "exact", head: true }).eq("group_id", id),
      ]);
      if ((pc ?? 0) > 0 || (sc ?? 0) > 0) return alert("⚠️ Cannot delete Group. It has papers/subjects under it.");
    }
    if (table === "papers") {
      const { count } = await supabase.from("subjects").select("*", { count: "exact", head: true }).eq("paper_id", id);
      if ((count ?? 0) > 0) return alert("⚠️ Cannot delete Paper. It has subjects under it.");
    }
    if (!confirm("Delete this item?")) return;
    await supabase.from(table).delete().eq("id", id);
    await load();
  }

  return (
    <div>
      <div className="flex flex-wrap gap-2 mb-3">
        {level.has_groups && (
          <button onClick={() => setAdding("group")} className="text-sm bg-blue-100 px-2 py-1 rounded hover:bg-blue-200">+ Add Group</button>
        )}
        {level.has_papers && !level.has_groups && (
          <button onClick={() => setAdding("paper")} className="text-sm bg-teal-100 px-2 py-1 rounded hover:bg-teal-200">+ Add Paper</button>
        )}
        {!level.has_groups && !level.has_papers && (
          <button onClick={() => setAdding("subject")} className="text-sm bg-green-100 px-2 py-1 rounded hover:bg-green-200">+ Add Subject</button>
        )}
      </div>

      {adding && (
        <div className="flex gap-2 mb-3">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={`Enter ${adding} name`}
            className="flex-1 p-2 border border-gray-300 rounded-lg"
          />
          <button onClick={addItem} className="px-3 py-2 bg-blue-600 text-white rounded-lg">Add</button>
          <button onClick={() => { setAdding(null); setNewName(""); }} className="px-3 py-2 bg-gray-200 rounded-lg">Cancel</button>
        </div>
      )}

      <ul className="space-y-2">
        {groups.map(g => (
          <CollapsibleRow
            key={g.id}
            icon="🧱"
            title={g.group_name}
            onRename={(t) => rename("groups", g.id, t)}
            onDelete={() => safeDelete("groups", g.id)}
            expanded={!!expanded[g.id]}
            onToggle={() => toggle(g.id)}
          >
            <GroupBranch group={g} level={level} />
          </CollapsibleRow>
        ))}

        {papers.map(p => (
          <CollapsibleRow
            key={p.id}
            icon="📄"
            title={`${p.paper_number ? p.paper_number + ": " : ""}${p.paper_title}`}
            onRename={(t) => rename("papers", p.id, t)}
            onDelete={() => safeDelete("papers", p.id)}
            expanded={!!expanded[p.id]}
            onToggle={() => toggle(p.id)}
          >
            <PaperBranch paper={p} />
          </CollapsibleRow>
        ))}

        {subjects.map(s => (
          <LeafRow
            key={s.id}
            label={s.subject_name}
            onRename={(t) => rename("subjects", s.id, t)}
            onDelete={() => safeDelete("subjects", s.id)}
            subjectId={s.id}
          />
        ))}
      </ul>
    </div>
  );
}

/* --- Group branch --- */
function GroupBranch({ group, level }: { group: Group; level: Level }) {
  const [papers, setPapers] = useState<Paper[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [adding, setAdding] = useState<null | "paper" | "subject">(null);
  const [name, setName] = useState("");

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [group.id]);

  async function load() {
    if (level.has_papers) {
      const { data } = await supabase.from("papers").select("*").eq("group_id", group.id).order("paper_number");
      setPapers((data || []) as Paper[]);
      setSubjects([]);
    } else {
      const { data } = await supabase.from("subjects").select("*").eq("group_id", group.id).is("paper_id", null).order("subject_name");
      setSubjects((data || []) as Subject[]);
      setPapers([]);
    }
  }

  function toggle(id: string) { setExpanded(prev => ({ ...prev, [id]: !prev[id] })); }

  async function addItem() {
    const t = name.trim();
    if (!t) return;
    if (adding === "paper") {
      const { count } = await supabase.from("papers").select("*", { count: "exact", head: true }).eq("group_id", group.id);
      await supabase.from("papers").insert([{ level_id: level.id, group_id: group.id, paper_title: t, paper_number: `Paper ${((count ?? 0) + 1)}` }]);
    } else {
      await supabase.from("subjects").insert([{ level_id: level.id, group_id: group.id, paper_id: null, subject_name: t }]);
    }
    setName(""); setAdding(null); await load();
  }

  async function rename(table: "papers" | "subjects", id: string, label: string) {
    const payload = table === "papers" ? { paper_title: label } : { subject_name: label };
    await supabase.from(table).update(payload).eq("id", id);
    await load();
  }

  async function safeDelete(table: "papers" | "subjects", id: string) {
    if (table === "papers") {
      const { count } = await supabase.from("subjects").select("*", { count: "exact", head: true }).eq("paper_id", id);
      if ((count ?? 0) > 0) return alert("⚠️ Cannot delete Paper. It has subjects under it.");
    }
    if (!confirm("Delete this item?")) return;
    await supabase.from(table).delete().eq("id", id);
    await load();
  }

  return (
    <div className="pl-5 py-2 bg-gray-50">
      <div className="flex flex-wrap gap-2 mb-2">
        {level.has_papers ? (
          <button onClick={() => setAdding("paper")} className="text-sm bg-teal-100 px-2 py-1 rounded hover:bg-teal-200">+ Add Paper</button>
        ) : (
          <button onClick={() => setAdding("subject")} className="text-sm bg-green-100 px-2 py-1 rounded hover:bg-green-200">+ Add Subject</button>
        )}
      </div>

      {adding && (
        <div className="flex gap-2 mb-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Enter ${adding} name`} className="flex-1 p-2 border border-gray-300 rounded-lg" />
          <button onClick={addItem} className="px-3 py-2 bg-blue-600 text-white rounded-lg">Add</button>
          <button onClick={() => { setAdding(null); setName(""); }} className="px-3 py-2 bg-gray-200 rounded-lg">Cancel</button>
        </div>
      )}

      <ul className="space-y-2">
        {papers.map(p => (
          <CollapsibleRow
            key={p.id}
            icon="📄"
            title={`${p.paper_number ? p.paper_number + ": " : ""}${p.paper_title}`}
            onRename={(t) => rename("papers", p.id, t)}
            onDelete={() => safeDelete("papers", p.id)}
            expanded={!!expanded[p.id]}
            onToggle={() => toggle(p.id)}
          >
            <PaperBranch paper={p} />
          </CollapsibleRow>
        ))}

        {subjects.map(s => (
          <LeafRow
            key={s.id}
            label={s.subject_name}
            onRename={(t) => rename("subjects", s.id, t)}
            onDelete={() => safeDelete("subjects", s.id)}
            subjectId={s.id}
          />
        ))}
      </ul>
    </div>
  );
}

/* --- Paper branch --- */
function PaperBranch({ paper }: { paper: Paper }) {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [adding, setAdding] = useState<boolean>(false);
  const [name, setName] = useState("");

  useEffect(() => { (async () => {
    const { data } = await supabase.from("subjects").select("*").eq("paper_id", paper.id).order("subject_name");
    setSubjects((data || []) as Subject[]);
  })(); }, [paper.id]);

  async function addSubject() {
    const t = name.trim();
    if (!t) return;
    await supabase.from("subjects").insert([{ level_id: paper.level_id, group_id: paper.group_id, paper_id: paper.id, subject_name: t }]);
    setName(""); setAdding(false);
    const { data } = await supabase.from("subjects").select("*").eq("paper_id", paper.id).order("subject_name");
    setSubjects((data || []) as Subject[]);
  }

  async function rename(id: string, label: string) {
    await supabase.from("subjects").update({ subject_name: label }).eq("id", id);
    const { data } = await supabase.from("subjects").select("*").eq("paper_id", paper.id).order("subject_name");
    setSubjects((data || []) as Subject[]);
  }

  async function safeDelete(id: string) {
    if (!confirm("Delete this subject?")) return;
    await supabase.from("subjects").delete().eq("id", id);
    const { data } = await supabase.from("subjects").select("*").eq("paper_id", paper.id).order("subject_name");
    setSubjects((data || []) as Subject[]);
  }

  return (
    <div className="pl-5 py-2 bg-gray-50">
      <div className="flex flex-wrap gap-2 mb-2">
        <button onClick={() => setAdding(true)} className="text-sm bg-green-100 px-2 py-1 rounded hover:bg-green-200">+ Add Subject</button>
      </div>

      {adding && (
        <div className="flex gap-2 mb-2">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter subject name" className="flex-1 p-2 border border-gray-300 rounded-lg" />
          <button onClick={addSubject} className="px-3 py-2 bg-blue-600 text-white rounded-lg">Add</button>
          <button onClick={() => { setAdding(false); setName(""); }} className="px-3 py-2 bg-gray-200 rounded-lg">Cancel</button>
        </div>
      )}

      <ul className="space-y-2">
        {subjects.map(s => (
          <LeafRow
            key={s.id}
            label={s.subject_name}
            onRename={(t) => rename(s.id, t)}
            onDelete={() => safeDelete(s.id)}
            subjectId={s.id}
          />
        ))}
      </ul>
    </div>
  );
}

/* --- Collapsible container --- */
function CollapsibleRow({
  icon, title, children, expanded, onToggle, onRename, onDelete,
}: {
  icon: string;
  title: string;
  children: React.ReactNode;
  expanded: boolean;
  onToggle: () => void;
  onRename: (newLabel: string) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(title);
  useEffect(() => setVal(title), [title]);

  return (
    <li className="border border-gray-200 rounded">
      <div className="flex justify-between items-center bg-gray-100 px-3 py-1">
        <div className="flex items-center gap-2">
          <button onClick={onToggle} className="text-sm text-gray-600">{expanded ? "▲" : "▼"}</button>
          {editing ? (
            <input value={val} onChange={(e) => setVal(e.target.value)} className="px-2 py-1 border rounded" />
          ) : (
            <span>{icon} {title}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {editing ? (
            <>
              <button onClick={async () => { await onRename(val.trim()); setEditing(false); }} className="text-sm bg-blue-600 text-white px-2 py-1 rounded">Save</button>
              <button onClick={() => { setEditing(false); setVal(title); }} className="text-sm bg-gray-200 px-2 py-1 rounded">Cancel</button>
            </>
          ) : (
            <button onClick={() => setEditing(true)} className="text-sm text-blue-600">🖊 Edit</button>
          )}
          <button onClick={onDelete} className="text-sm text-red-600">🗑 Delete</button>
        </div>
      </div>

      {expanded && <div className="pl-5 py-2 bg-gray-50">{children}</div>}
    </li>
  );
}

/* --- Leaf subject row with Manage Chapters --- */
function LeafRow({
  label,
  onRename,
  onDelete,
  subjectId,
}: {
  label: string;
  onRename: (newLabel: string) => Promise<void>;
  onDelete: () => Promise<void>;
  subjectId: string;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(label);
  const router = useRouter();
  useEffect(() => setVal(label), [label]);

  return (
    <li className="pl-3 flex justify-between items-center">
      <div className="flex items-center gap-2">
        <span>📘</span>
        {editing ? (
          <input value={val} onChange={(e) => setVal(e.target.value)} className="px-2 py-1 border rounded" />
        ) : (
          <span>{label}</span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {editing ? (
          <>
            <button onClick={async () => { await onRename(val.trim()); setEditing(false); }} className="text-xs bg-blue-600 text-white px-2 py-1 rounded">Save</button>
            <button onClick={() => { setEditing(false); setVal(label); }} className="text-xs bg-gray-200 px-2 py-1 rounded">Cancel</button>
          </>
        ) : (
          <button onClick={() => setEditing(true)} className="text-xs text-blue-600">🖊 Edit</button>
        )}
        <button onClick={onDelete} className="text-xs text-red-600">🗑 Delete</button>
        <button onClick={() => router.push(`/chapters?subject_id=${subjectId}`)} className="text-xs text-green-700 bg-green-100 px-2 py-1 rounded hover:bg-green-200">
          📚 Manage Chapters
        </button>
      </div>
    </li>
  );
}
