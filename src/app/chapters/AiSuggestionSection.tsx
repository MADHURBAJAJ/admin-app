"use client";

import React, { useEffect, useState } from "react";
import { Dialog } from "@headlessui/react";
import { supabase } from "@/lib/supabaseClient";

export default function AiSuggestionSection({
  subjectId,
  onChaptersAdded,
}: {
  subjectId: string;
  onChaptersAdded: () => void;
}) {
  const [meta, setMeta] = useState<any>(null);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  // chat state
  const [showChat, setShowChat] = useState(false);
  const [chatHistory, setChatHistory] = useState<{ role: string; content: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [thinking, setThinking] = useState(false);

  /* -------------------- 1. Fetch metadata -------------------- */
  useEffect(() => {
    const fetchMeta = async () => {
      try {
        const { data: subject } = await supabase
          .from("subjects")
          .select("subject_name, level_id, group_id, paper_id")
          .eq("id", subjectId)
          .single();
        if (!subject) return;

        const { data: level } = await supabase
          .from("levels")
          .select("level_name, course_id")
          .eq("id", subject.level_id)
          .single();

        const { data: course } = await supabase
          .from("courses")
          .select("course_name")
          .eq("id", level?.course_id)
          .single();

        const group =
          subject.group_id &&
          (await supabase
            .from("groups")
            .select("group_name")
            .eq("id", subject.group_id)
            .single()).data;

        const paper =
          subject.paper_id &&
          (await supabase
            .from("papers")
            .select("paper_title")
            .eq("id", subject.paper_id)
            .single()).data;

        setMeta({
          course: course?.course_name || "Unknown Course",
          level: level?.level_name || "Unknown Level",
          group: group?.group_name || null,
          paper: paper?.paper_title || null,
          subject: subject.subject_name,
        });
      } catch (e) {
        console.error("Error fetching metadata:", e);
      }
    };

    fetchMeta();
  }, [subjectId]);

  /* -------------------- 2. Quick Suggest -------------------- */
  const handleSuggest = async () => {
    if (!meta) return alert("Metadata not loaded yet!");
    setLoading(true);

    const res = await fetch("/api/aiAssistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "suggest", meta }),
    });

    const { chapters } = await res.json();
    setSuggestions(chapters || []);
    setSelected((chapters || []).map((c: any) => c.chapter_title));
    setLoading(false);
  };

  /* -------------------- 3. Chat messages -------------------- */
  const sendChatMessage = async () => {
    if (!chatInput.trim()) return;
    const newMsg = { role: "user", content: chatInput.trim() };
    const newHistory = [...chatHistory, newMsg];
    setChatHistory(newHistory);
    setChatInput("");
    setThinking(true);

    const res = await fetch("/api/aiAssistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "chat", messages: newHistory, meta }),
    });

    const data = await res.json();
    const aiMsg = { role: "assistant", content: data.reply || "(no response)" };
    setChatHistory([...newHistory, aiMsg]);
    setThinking(false);
  };

  /* -------------------- 4. Generate chapters (using chat context) -------------------- */
  const generateFromContext = async (closeAfter = true) => {
    setThinking(true);
    const res = await fetch("/api/aiAssistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "generate", messages: chatHistory, meta }),
    });
    const { chapters } = await res.json();
    setSuggestions(chapters || []);
    setSelected((chapters || []).map((c: any) => c.chapter_title));
    setThinking(false);
    if (closeAfter) setShowChat(false);
  };

  /* -------------------- 5. Add chapters to DB -------------------- */
  const addSelected = async () => {
  if (!selected.length) return alert("Select at least one chapter");

  // ✅ Fetch current highest chapter_number for this subject
  const { data: existing, error: fetchError } = await supabase
    .from("chapters")
    .select("chapter_number")
    .eq("subject_id", subjectId)
    .order("chapter_number", { ascending: false })
    .limit(1);

  if (fetchError) {
    alert("Error checking existing chapters: " + fetchError.message);
    return;
  }

  const startIndex = existing?.[0]?.chapter_number
    ? existing[0].chapter_number + 1
    : 1;

  const payload = suggestions
    .filter((c) => selected.includes(c.chapter_title))
    .map((c, i) => ({
      subject_id: subjectId,
      chapter_name: c.chapter_title,
      chapter_summary: c.chapter_summary || "",
      chapter_number: startIndex + i,  // ✅ continues numbering
    }));

  const { error } = await supabase.from("chapters").insert(payload);
  if (error) alert("Error adding chapters: " + error.message);
  else {
    alert("✅ Chapters added!");
    setSuggestions([]);
    setSelected([]);
    onChaptersAdded();
  }
};


  return (
    <div className="mb-6 bg-gray-50 p-4 rounded-lg border">
      <h3 className="font-semibold mb-3">
        ✨ AI-Assisted Chapter Builder{" "}
        {meta && (
          <span className="text-gray-500 text-sm">
            ({meta.course} → {meta.level}
            {meta.group ? ` → ${meta.group}` : ""}
            {meta.paper ? ` → ${meta.paper}` : ""} → {meta.subject})
          </span>
        )}
      </h3>

      {/* ---------- Main buttons ---------- */}
      {/* ---------- Main buttons ---------- */}
<div className="flex flex-wrap gap-3 mb-3">
  <button
    onClick={handleSuggest}
    disabled={loading}
    className="bg-purple-600 text-white px-3 py-2 rounded hover:bg-purple-700 disabled:bg-gray-300"
  >
    {loading ? "Fetching..." : "⚡ Quick Suggest Chapters"}
  </button>
  <button
    onClick={() => setShowChat(true)}
    className="bg-blue-600 text-white px-3 py-2 rounded hover:bg-blue-700"
  >
    💬 Open Chat Mode
  </button>
</div>

{/* ---------- Suggestion List ---------- */}
{suggestions.length > 0 && (
  <div>
    <div className="flex justify-between items-center mb-2">
      <button
        className="text-sm text-blue-600 underline"
        onClick={() =>
          setSelected(
            selected.length === suggestions.length
              ? []
              : suggestions.map((c) => c.chapter_title)
          )
        }
      >
        {selected.length === suggestions.length
          ? "Deselect All"
          : "Select All"}
      </button>
      <button
        onClick={addSelected}
        className="bg-green-600 text-white px-3 py-1 rounded hover:bg-green-700"
      >
        ➕ Add Selected
      </button>
    </div>

    <div className="space-y-1 max-h-64 overflow-y-auto border-t pt-2">
      {suggestions.map((s) => (
        <label
          key={s.chapter_title}
          className="flex items-start gap-2 p-1 rounded hover:bg-gray-100"
        >
          <input
            type="checkbox"
            checked={selected.includes(s.chapter_title)}
            onChange={() =>
              setSelected((prev) =>
                prev.includes(s.chapter_title)
                  ? prev.filter((c) => c !== s.chapter_title)
                  : [...prev, s.chapter_title]
              )
            }
          />
          <div>
            <span className="font-medium">{s.chapter_title}</span>
            {s.chapter_summary && (
              <p className="text-xs text-gray-500">{s.chapter_summary}</p>
            )}
          </div>
        </label>
      ))}
    </div>
  </div>
)}

      {/* ---------- Chat modal ---------- */}
      <Dialog
        open={showChat}
        onClose={() => setShowChat(false)}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
      >
        <Dialog.Panel className="bg-white rounded-xl p-5 w-[90%] max-w-2xl h-[80vh] flex flex-col">
          <Dialog.Title className="text-lg font-semibold mb-2">
            🧠 AI Chat — {meta?.subject || "Subject"}
          </Dialog.Title>

          {/* Chat area */}
          <div className="flex-1 overflow-y-auto border rounded p-2 mb-2 bg-gray-50">
            {chatHistory.map((m, i) => (
              <div
                key={i}
                className={`mb-2 ${
                  m.role === "user" ? "text-right" : "text-left text-blue-700"
                }`}
              >
                <div className="inline-block bg-white border rounded-lg px-2 py-1 text-sm max-w-[80%]">
                  {m.content}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="text-gray-400 text-sm italic">
                AI is thinking...
              </div>
            )}
          </div>

          {/* Input bar */}
          <div className="flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendChatMessage()}
              placeholder="Ask or refine chapters..."
              className="flex-1 border rounded-lg p-2 text-sm"
            />
            <button
              onClick={sendChatMessage}
              className="bg-blue-600 text-white px-3 py-1 rounded hover:bg-blue-700"
            >
              Send
            </button>
          </div>

          {/* Footer actions */}
          <div className="flex justify-between items-center mt-3">
            <div className="flex gap-2">
              <button
                onClick={() => generateFromContext(false)}
                disabled={thinking}
                className="bg-teal-600 text-white px-3 py-1 rounded hover:bg-teal-700 disabled:bg-gray-400"
              >
                🔁 Regenerate Based on Chat
              </button>
              <button
                onClick={() => generateFromContext(true)}
                disabled={thinking}
                className="bg-purple-600 text-white px-3 py-1 rounded hover:bg-purple-700 disabled:bg-gray-400"
              >
                ⚡ Generate Final Chapters
              </button>
            </div>

            <button
              onClick={() => {
                setShowChat(false);
                setChatHistory([]);
              }}
              className="text-gray-500 text-sm hover:underline"
            >
              Close
            </button>
          </div>
        </Dialog.Panel>
      </Dialog>
    </div>
  );
}
