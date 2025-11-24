"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { useRouter } from "next/navigation";

type Course = {
  id: string;
  course_name: string;
};

export default function CoursesPage() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCourse, setNewCourse] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const router = useRouter();

  useEffect(() => {
    fetchCourses();
  }, []);

  async function fetchCourses() {
    setLoading(true);
    const { data, error } = await supabase.from("courses").select("*").order("course_name");
    if (error) alert("Error loading courses: " + error.message);
    else setCourses(data as Course[]);
    setLoading(false);
  }

  async function addCourse() {
    if (!newCourse.trim()) return alert("Enter a course name");
    const { error } = await supabase.from("courses").insert([{ course_name: newCourse.trim() }]);
    if (error) alert(error.message);
    else {
      setNewCourse("");
      fetchCourses();
    }
  }

  async function updateCourse(id: string) {
    if (!editName.trim()) return alert("Enter a valid name");
    const { error } = await supabase
      .from("courses")
      .update({ course_name: editName.trim() })
      .eq("id", id);
    if (error) alert(error.message);
    else {
      setEditingId(null);
      fetchCourses();
    }
  }

  async function deleteCourse(id: string) {
    // Check if course has levels first
    const { count } = await supabase
      .from("levels")
      .select("*", { count: "exact", head: true })
      .eq("course_id", id);

    if ((count ?? 0) > 0) {
      alert("⚠️ Cannot delete this course. It already has levels defined.");
      return;
    }

    if (!confirm("Delete this course?")) return;
    const { error } = await supabase.from("courses").delete().eq("id", id);
    if (error) alert(error.message);
    else fetchCourses();
  }

  function goToLevels(courseId: string) {
    router.push(`/levels?course=${courseId}`);
  }

  return (
    <main className="min-h-screen bg-gray-50 p-4 flex flex-col items-center">
      <div className="w-full max-w-4xl">
        <h1 className="text-2xl font-bold text-gray-800 mb-4">📘 Manage Courses</h1>

        {/* Add new course */}
        <div className="bg-white p-4 rounded-xl shadow mb-6">
          <h2 className="text-lg font-semibold text-gray-700 mb-2">Add New Course</h2>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Enter course name"
              className="flex-1 p-2 border border-gray-300 rounded-lg"
              value={newCourse}
              onChange={(e) => setNewCourse(e.target.value)}
            />
            <button
              onClick={addCourse}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Add
            </button>
          </div>
        </div>

        {/* List of existing courses */}
        <div className="bg-white p-4 rounded-xl shadow">
          <h2 className="text-lg font-semibold text-gray-700 mb-3">Existing Courses</h2>

          {loading ? (
            <p className="text-gray-500">Loading...</p>
          ) : courses.length === 0 ? (
            <p className="text-gray-500">No courses added yet.</p>
          ) : (
            <table className="w-full text-sm border">
              <thead className="bg-gray-100">
                <tr>
                  <th className="p-2 text-left">Course Name</th>
                  <th className="p-2 text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="p-2">
                      {editingId === c.id ? (
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="p-1 border rounded w-full"
                        />
                      ) : (
                        c.course_name
                      )}
                    </td>
                    <td className="p-2 text-center space-x-2">
                      {editingId === c.id ? (
                        <>
                          <button
                            onClick={() => updateCourse(c.id)}
                            className="text-sm bg-blue-600 text-white px-2 py-1 rounded"
                          >
                            Save
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="text-sm bg-gray-200 px-2 py-1 rounded"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              setEditingId(c.id);
                              setEditName(c.course_name);
                            }}
                            className="text-blue-600 hover:underline"
                          >
                            🖊 Edit
                          </button>
                          <button
                            onClick={() => deleteCourse(c.id)}
                            className="text-red-600 hover:underline"
                          >
                            🗑 Delete
                          </button>
                          <button
                            onClick={() => goToLevels(c.id)}
                            className="text-green-600 hover:underline"
                          >
                            🧩 Manage Levels
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </main>
  );
}
