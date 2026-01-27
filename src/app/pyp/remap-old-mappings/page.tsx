"use client";
import React, { useState } from "react";

export default function RemapOldMappingsPage() {
  const [manual, setManual] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [nodes, setNodes] = useState<any[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  React.useEffect(() => {
    setLoading(true);
    fetch("/api/pyp/remap-old-mappings", { method: "POST" })
      .then((res) => res.json())
      .then((data) => {
        setManual(data.manual || []);
      })
      .finally(() => setLoading(false));
    fetch("/api/chapter-tree/nodes") // You should implement this API to return all nodes
      .then((res) => res.json())
      .then((data) => setNodes(data.nodes || []));
  }, []);

  const handleSave = async (mappingId: string, topicId: string, subtopicId: string, conceptId: string) => {
    setSaving(mappingId);
    await fetch("/api/pyp/question-mappings/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: mappingId, topicId, subtopicId, conceptId }),
    });
    setManual((prev) => prev.filter((m) => m.id !== mappingId));
    setSaving(null);
  };

  return (
    <div className="max-w-3xl mx-auto p-6">
      <h1 className="text-2xl font-bold mb-4">Remap Old Mappings</h1>
      {loading ? (
        <div>Remapping by name…</div>
      ) : manual.length === 0 ? (
        <div className="text-green-600">No manual remapping needed!</div>
      ) : (
        <table className="w-full border mt-4">
          <thead>
            <tr className="bg-gray-100">
              <th className="p-2 text-left">Question ID</th>
              <th className="p-2 text-left">Topic</th>
              <th className="p-2 text-left">Subtopic</th>
              <th className="p-2 text-left">Concept</th>
              <th className="p-2 text-left">Actions</th>
            </tr>
          </thead>
          <tbody>
            {manual.map((m, idx) => (
              <tr key={idx} className="border-b">
                <td className="p-2">{m.pyp_question_id}</td>
                <td className="p-2">
                  <select defaultValue={m.topicId || ""} disabled={saving === m.id} onChange={e => m.topicId = e.target.value}>
                    <option value="">Select</option>
                    {nodes.filter(n => n.node_type === "topic").map(n => (
                      <option key={n.id} value={n.id}>{n.title}</option>
                    ))}
                  </select>
                </td>
                <td className="p-2">
                  <select defaultValue={m.subtopicId || ""} disabled={saving === m.id} onChange={e => m.subtopicId = e.target.value}>
                    <option value="">Select</option>
                    {nodes.filter(n => n.node_type === "subtopic").map(n => (
                      <option key={n.id} value={n.id}>{n.title}</option>
                    ))}
                  </select>
                </td>
                <td className="p-2">
                  <select defaultValue={m.conceptId || ""} disabled={saving === m.id} onChange={e => m.conceptId = e.target.value}>
                    <option value="">Select</option>
                    {nodes.filter(n => n.node_type === "concept").map(n => (
                      <option key={n.id} value={n.id}>{n.title}</option>
                    ))}
                  </select>
                </td>
                <td className="p-2">
                  <button
                    className="text-blue-600 underline"
                    disabled={saving === m.id}
                    onClick={() => handleSave(m.id, m.topicId, m.subtopicId, m.conceptId)}
                  >
                    {saving === m.id ? "Saving…" : "Confirm"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
