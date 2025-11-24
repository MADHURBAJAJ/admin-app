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

export default function LevelsPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [levels, setLevels] = useState<Level[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  );

  const [showEditModal, setShowEditModal] = useState(false);
  const [editingLevel, setEditingLevel] = useState<Level | null>(null);
  const [groupFlag, setGroupFlag] = useState(false);
  const [paperFlag, setPaperFlag] = useState(false);

  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    fetchCourses();
  }, []);

  useEffect(() => {
    const preselect = searchParams.get("course");
    if (preselect && courses.length > 0) {
      setSelectedCourseId(preselect);
      handleCourseSelect(preselect);
    }
  }, [courses, searchParams]);

  async function fetchCourses() {
    const { data } = await supabase.from("courses").select("*").order("course_name");
    if (data) setCourses(data);
  }

  async function handleCourseSelect(courseId: string) {
    setSelectedCourseId(courseId);
    if (!courseId) {
      setLevels([]);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from("levels")
      .select("*")
      .eq("course_id", courseId)
      .order("level_name");
    setLevels((data || []) as Level[]);
    setLoading(false);
  }

  async function addLevel() {
    const name = prompt("Enter level name (e.g., Foundation, Intermediate):");
    if (!name?.trim() || !selectedCourseId) return;
    const { error } = await supabase
      .from("levels")
      .insert([{ course_id: selectedCourseId, level_name: name.trim() }]);
    if (error) alert(error.message);
    else await handleCourseSelect(selectedCourseId);
  }

  async function deleteLevel(level: Level) {
    const [{ count: gc }, { count: pc }, { count: sc }] = await Promise.all([
      supabase.from("groups").select("*", { count: "exact", head: true }).eq("level_id", level.id),
      supabase.from("papers").select("*", { count: "exact", head: true }).eq("level_id", level.id),
      supabase.from("subjects").select("*", { count: "exact", head: true }).eq("level_id", level.id),
    ]);

    if ((gc ?? 0) > 0 || (pc ?? 0) > 0 || (sc ?? 0) > 0) {
      alert("⚠️ Cannot delete this level. It already has groups/papers/subjects under it.");
      return;
    }

    if (!confirm(`Delete level "${level.level_name}"?`)) return;
    const { error } = await supabase.from("levels").delete().eq("id", level.id);
    if (error) alert(error.message);
    else await handleCourseSelect(selectedCourseId);
  }

  function openEditModal(level: Level) {
    setEditingLevel(level);
    setGroupFlag(level.has_groups);
    setPaperFlag(level.has_papers);
    setShowEditModal(true);
  }

  async function saveStructureChanges() {
    if (!editingLevel) return;

    if (editingLevel.has_groups && !groupFlag) {
      const { count } = await supabase
        .from("groups")
        .select("*", { count: "exact", head: true })
        .eq("level_id", editingLevel.id);
      if ((count ?? 0) > 0) {
        alert("⚠️ Cannot disable groups — this level already has groups defined.");
        return;
      }
    }
    if (editingLevel.has_papers && !paperFlag) {
      const { count } = await supabase
        .from("papers")
        .select("*", { count: "exact", head: true })
        .eq("level_id", editingLevel.id);
      if ((count ?? 0) > 0) {
        alert("⚠️ Cannot disable papers — this level already has papers defined.");
        return;
      }
    }

    const { error } = await supabase
      .from("levels")
      .update({ has_groups: groupFlag, has_papers: paperFlag })
      .eq("id", editingLevel.id);
    if (error) alert(error.message);
    else {
      await handleCourseSelect(selectedCourseId);
      setShowEditModal(false);
    }
  }

  return (
    <main className="min-h-screen bg-gray-50 p-4 flex flex-col items-center">
      <div className="w-full max-w-4xl">
        {/* Breadcrumb */}
        <div className="text-sm text-gray-600 mb-4">
          <span
            onClick={() => router.push("/courses")}
            className="cursor-pointer text-blue-600 hover:underline"
          >
            🏠 Courses
          </span>{" "}
          → Levels{" "}
          {selectedCourse && (
            <span className="text-gray-800 font-medium">
              → {selectedCourse.course_name}
            </span>
          )}
        </div>

        <h1 className="text-2xl font-bold text-gray-800 mb-4">📘 Manage Levels & Structure</h1>

        {/* Course selector */}
        <div className="bg-white p-4 rounded-xl shadow mb-6">
          <label className="block text-gray-700 font-semibold mb-1">
            Select Course
          </label>
          <select
            className="w-full p-2 border border-gray-300 rounded-lg"
            value={selectedCourseId}
            onChange={(e) => handleCourseSelect(e.target.value)}
          >
            <option value="">-- Choose Course --</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.course_name}
              </option>
            ))}
          </select>
        </div>

        {/* Levels List */}
        {selectedCourse && (
          <div className="bg-white p-4 rounded-xl shadow">
            <div className="flex justify-between items-center mb-3">
              <h2 className="text-xl font-semibold text-gray-800">
                Levels under {selectedCourse.course_name}
              </h2>
              <button
                onClick={addLevel}
                className="bg-blue-600 text-white px-3 py-2 rounded-lg hover:bg-blue-700 text-sm"
              >
                + Add Level
              </button>
            </div>

            {loading ? (
              <p className="text-gray-500">Loading levels...</p>
            ) : levels.length === 0 ? (
              <p className="text-gray-500">No levels added yet.</p>
            ) : (
              <table className="w-full text-sm border">
                <thead className="bg-gray-100">
                  <tr>
                    <th className="p-2 text-left">Level Name</th>
                    <th className="p-2 text-center">Groups</th>
                    <th className="p-2 text-center">Papers</th>
                    <th className="p-2 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {levels.map((lvl) => (
                    <tr key={lvl.id} className="border-t">
                      <td className="p-2">{lvl.level_name}</td>
                      <td className="p-2 text-center">
                        {lvl.has_groups ? "✅ Yes" : "❌ No"}
                      </td>
                      <td className="p-2 text-center">
                        {lvl.has_papers ? "✅ Yes" : "❌ No"}
                      </td>
                      <td className="p-2 text-center space-x-2">
                        

                        <button
                          onClick={() => openEditModal(lvl)}
                          className="text-blue-600 hover:underline"
                        >
                          🖊 Edit
                        </button>
                        <button
                          onClick={() => deleteLevel(lvl)}
                          className="text-red-600 hover:underline"
                        >
                          🗑 Delete
                        </button>
                        <button
                          onClick={() => router.push(`/subjects?course=${selectedCourseId}&level=${lvl.id}`)}
                          className="text-green-600 hover:underline"
                        >
                          📘 Manage Subjects
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {showEditModal && editingLevel && (
        <div className="fixed inset-0 bg-black bg-opacity-30 flex justify-center items-center z-50">
          <div className="bg-white p-6 rounded-xl shadow-xl w-[90%] max-w-md">
            <h3 className="text-xl font-bold mb-4 text-gray-800">
              Edit Structure — {editingLevel.level_name}
            </h3>

            <div className="space-y-3 mb-6">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={groupFlag}
                  onChange={(e) => setGroupFlag(e.target.checked)}
                />
                <span>Has Groups</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={paperFlag}
                  onChange={(e) => setPaperFlag(e.target.checked)}
                />
                <span>Has Papers</span>
              </label>
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowEditModal(false)}
                className="px-3 py-2 bg-gray-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={saveStructureChanges}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
