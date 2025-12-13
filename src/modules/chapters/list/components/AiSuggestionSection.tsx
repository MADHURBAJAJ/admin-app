"use client";

import React, { useEffect, useState } from "react";
import { Dialog } from "@headlessui/react";
import { supabase } from "@/lib/supabaseClient";
import { getHierarchyByChapter } from "@/lib/getHierarchy";
import { callAiAssistant } from "@/modules/chapters/list/api/aiAssistant";

export default function AiSuggestionSection({
  subjectId,
  paperId,
  onChaptersAddedAction,
}: {
  subjectId: string | null;
  paperId: string | null;
  onChaptersAddedAction: () => void | Promise<void>;
}) {
  const [meta, setMeta] = useState<any>(null);
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  // Chat
  const [showChat, setShowChat] = useState(false);
  const [chatHistory, setChatHistory] = useState<
    { role: string; content: string }[]
  >([]);
  const [chatInput, setChatInput] = useState("");
  const [thinking, setThinking] = useState(false);

  /* -------------------------------------------------
     1. Fetch hierarchy using ANY chapter (new system)
     ------------------------------------------------- */
  useEffect(() => {
    const loadHierarchy = async () => {
      try {
        let chapterId: string | null = null;

        // pick ANY chapter in subject/paper to resolve full hierarchy
        const filterField = subjectId ? "subject_id" : "paper_id";
        const filterValue = subjectId || paperId;

        const { data: first } = await supabase
          .from("chapters")
          .select("id")
          .eq(filterField, filterValue)
          .order("chapter_number", { ascending: true })
          .limit(1);

        if (first && first.length > 0) {
          chapterId = first[0].id;
        }

        // If no chapter exists yet → minimal metadata
        if (!chapterId) {
          setMeta({
            course: null,
            level: null,
            group: null,
            paper: null,
            subject: null,
          });
          return;
        }

        const hierarchy = await getHierarchyByChapter(chapterId);
        setMeta(hierarchy);
      } catch (err) {
        console.error("Hierarchy load error:", err);
      }
    };

    loadHierarchy();
  }, [subjectId, paperId]);

  /* -------------------------------------------------
     Helper: build cleaned meta
     ------------------------------------------------- */
  const buildCleanMeta = () => ({
    course: meta?.course?.name || null,
    level: meta?.level?.name || null,
    group: meta?.group?.name || null,
    paper: meta?.paper?.name || null,
    subject: meta?.subject?.name || null,
  });

  /* -------------------------------------------------
     2. Quick Suggest
     ------------------------------------------------- */
  const handleSuggest = async () => {
    if (!meta) return alert("Hierarchy not loaded yet!");
    setLoading(true);

    try {
      const cleanedMeta = buildCleanMeta();

      const { chapters } = await callAiAssistant({
        mode: "suggest",
        meta: cleanedMeta,
      });

      setSuggestions(chapters || []);
      setSelected((chapters || []).map((c: any) => c.chapter_title));
    } catch (err) {
      console.error("AI suggest error:", err);
      alert("Error fetching AI suggestions");
    } finally {
      setLoading(false);
    }
  };

  /* -------------------------------------------------
     3. Chat messages
     ------------------------------------------------- */
  const sendChatMessage = async () => {
    if (!chatInput.trim()) return;

    const newMsg = { role: "user", content: chatInput.trim() };
    const updated = [...chatHistory, newMsg];
    setChatHistory(updated);
    setChatInput("");
    setThinking(true);

    try {
      const cleanedMeta = buildCleanMeta();

      const data = await callAiAssistant({
        mode: "chat",
        messages: updated,
        meta: cleanedMeta,
      });

      setChatHistory([
        ...updated,
        { role: "assistant", content: data.reply },
      ]);
    } catch (err) {
      console.error("AI chat error:", err);
      alert("Error in AI chat");
    } finally {
      setThinking(false);
    }
  };

  /* -------------------------------------------------
     4. Generate final chapters
     ------------------------------------------------- */
  const generateFromContext = async (close = true) => {
    setThinking(true);

    try {
      const cleanedMeta = buildCleanMeta();

      const { chapters } = await callAiAssistant({
        mode: "generate",
        messages: chatHistory,
        meta: cleanedMeta,
      });

      setSuggestions(chapters || []);
      setSelected((chapters || []).map((c: any) => c.chapter_title));

      if (close) setShowChat(false);
    } catch (err) {
      console.error("AI generate error:", err);
      alert("Error generating final chapters");
    } finally {
      setThinking(false);
    }
  };

  /* -------------------------------------------------
     5. Insert selected chapters
     ------------------------------------------------- */
  const addSelected = async () => {
    if (!selected.length) return alert("Select at least one chapter");

    const targetField = subjectId ? "subject_id" : "paper_id";
    const targetValue = subjectId || paperId;

    // Find existing numbering
    const { data: existing } = await supabase
      .from("chapters")
      .select("chapter_number")
      .eq(targetField, targetValue)
      .order("chapter_number", { ascending: false })
      .limit(1);

    const startIndex = existing?.[0]?.chapter_number
      ? existing[0].chapter_number + 1
      : 1;

    const payload = suggestions
      .filter((c) => selected.includes(c.chapter_title))
      .map((c, i) => ({
        chapter_name: c.chapter_title,
        chapter_summary: c.chapter_summary || "",
        chapter_number: startIndex + i,
        parent_id: null,
        level: 0,
        subject_id: subjectId || null,
        paper_id: paperId || null,
      }));

    const { error } = await supabase.from("chapters").insert(payload);

    if (error) alert("Error adding chapters: " + error.message);
    else {
      alert("✅ Chapters added");
      setSuggestions([]);
      setSelected([]);
      onChaptersAddedAction();
    }
  };

  /* -------------------------------------------------
     UI
     ------------------------------------------------- */

  const headerText = meta
    ? [
        meta.course?.name,
        meta.level?.name,
        meta.group?.name,
        meta.paper?.name,
        meta.subject?.name,
      ]
        .filter(Boolean)
        .join(" → ")
    : "Loading…";

  return (
    <div className="mb-6 bg-gray-50 p-4 rounded-lg border">
      <h3 className="font-semibold mb-3">
        ✨ AI-Assisted Chapter Builder{" "}
        <span className="text-gray-500 text-sm">({headerText})</span>
      </h3>

      <div className="flex flex-wrap gap-3 mb-3">
        <button
          onClick={handleSuggest}
          disabled={loading}
          className="bg-purple-600 text-white px-3 py-2 rounded"
        >
          {loading ? "Fetching…" : "⚡ Quick Suggest Chapters"}
        </button>

        <button
          onClick={() => setShowChat(true)}
          className="bg-blue-600 text-white px-3 py-2 rounded"
        >
          💬 Open Chat Mode
        </button>
      </div>

      {/* Suggestions list */}
      {suggestions.length > 0 && (
        <div>
          <div className="flex justify-between items-center mb-2">
            <button
              className="text-blue-600 underline text-sm"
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
              className="bg-green-600 text-white px-3 py-1 rounded"
            >
              ➕ Add Selected
            </button>
          </div>

          <div className="space-y-1 max-h-64 overflow-y-auto border-t pt-2">
            {suggestions.map((s) => (
              <label
                key={s.chapter_title}
                className="flex items-start gap-2 p-1"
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
                    <p className="text-xs text-gray-500">
                      {s.chapter_summary}
                    </p>
                  )}
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Chat Modal */}
      <Dialog
        open={showChat}
        onClose={() => setShowChat(false)}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/30"
      >
        <Dialog.Panel className="bg-white rounded-xl p-5 w-[90%] max-w-2xl h-[80vh] flex flex-col">
          <Dialog.Title className="text-lg font-semibold mb-2">
            🧠 AI Chat — {meta?.subject?.name || meta?.paper?.name}
          </Dialog.Title>

          <div className="flex-1 overflow-y-auto border rounded p-2 mb-2 bg-gray-50">
            {chatHistory.map((m, i) => (
              <div
                key={i}
                className={`mb-2 ${
                  m.role === "user"
                    ? "text-right"
                    : "text-left text-blue-700"
                }`}
              >
                <div className="inline-block bg-white border rounded px-2 py-1 text-sm max-w-[80%]">
                  {m.content}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="text-gray-400 text-sm">AI is thinking…</div>
            )}
          </div>

          <div className="flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendChatMessage()}
              placeholder="Ask or refine chapters…"
              className="flex-1 border rounded-lg p-2 text-sm"
            />
            <button
              onClick={sendChatMessage}
              className="bg-blue-600 text-white px-3 py-1 rounded"
            >
              Send
            </button>
          </div>

          <div className="flex justify-between items-center mt-3">
            <div className="flex gap-2">
              <button
                onClick={() => generateFromContext(false)}
                disabled={thinking}
                className="bg-teal-600 text-white px-3 py-1 rounded"
              >
                🔁 Regenerate
              </button>

              <button
                onClick={() => generateFromContext(true)}
                disabled={thinking}
                className="bg-purple-600 text-white px-3 py-1 rounded"
              >
                ⚡ Generate Final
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
