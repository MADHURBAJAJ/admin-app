'use client';
import React, { useEffect, useState } from "react";

export default function OrphanedMappingsPage() {
  const [orphaned, setOrphaned] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // TODO: Replace with real API call
    fetch("/api/pyp/orphaned-mappings/list")
      .then((res) => res.json())
      .then((data) => setOrphaned(data.mappings || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-3xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Orphaned PYP Mappings</h1>
      {loading ? (
        <div>Loading…</div>
      ) : orphaned.length === 0 ? (
        <div className="text-green-600">No orphaned mappings found!</div>
      ) : (
        <table className="w-full border mt-4">
          <thead>
            <tr className="bg-gray-100">
              <th className="p-2 text-left">Question ID</th>
              <th className="p-2 text-left">Topic ID</th>
              <th className="p-2 text-left">Subtopic ID</th>
              <th className="p-2 text-left">Concept ID</th>
              <th className="p-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {orphaned.map((m, idx) => (
              <tr key={idx} className="border-b">
                <td className="p-2">{m.pyp_question_id}</td>
                <td className="p-2">{m.chapter_tree_topic_id}</td>
                <td className="p-2">{m.chapter_tree_subtopic_id}</td>
                <td className="p-2">{m.chapter_tree_concept_id}</td>
                <td className="p-2">
                  <button className="text-blue-600 underline">Remap</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}