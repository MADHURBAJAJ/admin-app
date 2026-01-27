

"use client";
import { useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import MappingTreeModal from "./MappingTreeModal";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export default function MappingDebug() {
  const [mappings, setMappings] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [expanded, setExpanded] = useState<boolean>(false);
  const [remapResult, setRemapResult] = useState<any>(null);
  const [remapLoading, setRemapLoading] = useState(false);
  const [treeModalOpen, setTreeModalOpen] = useState(false);
  const [currentUnmatched, setCurrentUnmatched] = useState<any>(null);
  const [selectedMapping, setSelectedMapping] = useState<{
    concept: any;
    subtopic: any | null;
    topic: any | null;
  } | null>(null);
  const [expandedUnmatched, setExpandedUnmatched] = useState<Record<string, boolean>>({});
  const [mappedUnmatched, setMappedUnmatched] = useState<Record<string, boolean>>({});

  useEffect(() => {
    supabase
      .from("exam_topic_index")
      .select("*")
      .order("id", { ascending: false })
      .limit(10)
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setMappings(data || []);
      });
  }, []);

  const handleRemap = async () => {
    setRemapLoading(true);
    setRemapResult(null);
    try {
      const resp = await fetch("/api/pyp/remap-old-mappings-exam-topic-index", { method: "POST" });
      const json = await resp.json();
      setRemapResult(json);
    } catch (e: any) {
      setRemapResult({ error: e.message });
    } finally {
      setRemapLoading(false);
    }
  };

  if (error) return <div className="text-red-600">Error: {error}</div>;
  if (!mappings.length) return <div className="text-gray-600">No mappings found.</div>;

  // Find the first unmatched chapter_id and chapter_name for the right panel
  let unmatchedChapterId = null;
  let unmatchedChapterName = null;
  if (remapResult && remapResult.manual && remapResult.manual.length > 0) {
    unmatchedChapterId = remapResult.manual[0]?.chapter_id || null;
    unmatchedChapterName = remapResult.manual[0]?.chapter_name || null;
  }

  return (
    <div className="w-full flex gap-6 relative">
      {/* Left: Unmatched mappings and debug */}
      <div className={`flex-1 min-w-0 transition-all duration-300 ${treeModalOpen ? 'mr-[480px]' : ''}`}>
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 mb-4">
          <div className="flex items-center justify-between cursor-pointer" onClick={() => setExpanded((v) => !v)}>
            <h2 className="text-lg font-semibold text-yellow-800 mb-2 select-none">
              Latest 10 Mappings (Debug)
            </h2>
            <button
              className="text-yellow-800 focus:outline-none text-sm px-2 py-1 border border-yellow-200 rounded hover:bg-yellow-100"
              aria-label={expanded ? 'Collapse' : 'Expand'}
            >
              {expanded ? '−' : '+'}
            </button>
          </div>
          <div className="mt-2 flex gap-2 items-center">
            <button
              onClick={handleRemap}
              disabled={remapLoading}
              className="px-3 py-1 bg-yellow-600 text-white rounded hover:bg-yellow-700 disabled:opacity-50"
            >
              {remapLoading ? 'Remapping...' : 'Remap Old Mappings'}
            </button>
            {remapResult && (
              <span className={remapResult.error ? 'text-red-600' : 'text-green-700'}>
                {remapResult.error ? remapResult.error : `Updated: ${remapResult.updated}, Manual: ${remapResult.manual?.length || 0}`}
              </span>
            )}
          </div>
          {remapResult && remapResult.manual && remapResult.manual.length > 0 && (
            <div className="mt-4">
              <h3 className="text-yellow-900 font-semibold mb-2">Unmatched Items (Manual Mapping Needed)</h3>
              <div className="max-h-96 overflow-y-auto border border-yellow-100 rounded bg-white p-2">
                {remapResult.manual.map((item: any, idx: number) => {
                  const isExpanded = expandedUnmatched[item.id] || false;
                  const isMapped = mappedUnmatched[item.id] || false;
                  return (
                    <div
                      key={item.id || idx}
                      className={`mb-4 p-2 border-b border-yellow-100 rounded transition-colors ${isMapped ? 'bg-green-100 border-green-300' : 'bg-white'}`}
                    >
                      <div className="flex items-center justify-between cursor-pointer" onClick={() => setExpandedUnmatched(e => ({ ...e, [item.id]: !isExpanded }))}>
                        <span className="font-semibold text-xs text-gray-800">
                          Query ID: {item.id}
                        </span>
                        <span className={`text-xs ml-2 ${isMapped ? 'text-green-700' : 'text-gray-400'}`}>{isExpanded ? '−' : '+'}</span>
                      </div>
                      {isExpanded && (
                        <>
                          <div className="text-xs font-mono text-gray-800 whitespace-pre-wrap break-all mt-2">
                            <b>ID:</b> {item.id}<br/>
                            <b>Chapter ID:</b> {item.chapter_id || '—'}<br/>
                            <b>Chapter Name:</b> {item.chapter_name || '—'}<br/>
                            <b>Topic:</b> {item.topic_name} <span className="text-gray-500">({item.topic_chapter || 'No chapter'})</span><br/>
                            <b>Subtopic:</b> {item.subtopic_name} <span className="text-gray-500">({item.subtopic_chapter || 'No chapter'})</span><br/>
                            <b>Concept:</b> {item.concept_name} <span className="text-gray-500">({item.concept_chapter || 'No chapter'})</span><br/>
                          </div>
                          <button
                            className="mt-2 px-3 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 text-xs"
                            onClick={() => {
                              setCurrentUnmatched(item);
                              setTreeModalOpen(true);
                              setSelectedMapping(null);
                            }}
                            disabled={!item.chapter_id || isMapped}
                          >
                            Open Mapping Tree
                          </button>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {expanded && (
            <div className="mt-2">
              <label className="block text-sm font-medium text-yellow-900 mb-1">Select Mapping:</label>
              <select
                value={selectedIdx}
                onChange={e => setSelectedIdx(Number(e.target.value))}
                className="mb-3 p-2 border border-yellow-200 rounded w-full bg-yellow-50 text-yellow-900"
              >
                {mappings.map((m, idx) => (
                  <option key={m.id || idx} value={idx}>
                    {m.id ? `ID: ${m.id}` : `Mapping #${idx + 1}`}
                  </option>
                ))}
              </select>
              <div className="bg-white border border-yellow-100 rounded p-2 text-xs text-gray-800 overflow-x-auto">
                <pre className="whitespace-pre-wrap break-all">{JSON.stringify(mappings[selectedIdx], null, 2)}</pre>
                <div className="mt-2">
                  {mappings[selectedIdx]?.topic_id && (
                    <div><span className="font-semibold">topic_id:</span> {mappings[selectedIdx].topic_id}</div>
                  )}
                  {mappings[selectedIdx]?.subtopic_id && (
                    <div><span className="font-semibold">subtopic_id:</span> {mappings[selectedIdx].subtopic_id}</div>
                  )}
                  {mappings[selectedIdx]?.concept_id && (
                    <div><span className="font-semibold">concept_id:</span> {mappings[selectedIdx].concept_id}</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      {/* Mapping Tree Side Panel */}
      <div
        className={`fixed top-0 right-0 h-full z-50 transition-transform duration-300 bg-white border-l border-gray-200 shadow-lg ${treeModalOpen ? 'translate-x-0' : 'translate-x-full'} w-[480px]`}
        style={{ boxShadow: treeModalOpen ? '0 0 24px 0 rgba(0,0,0,0.08)' : 'none' }}
      >
        <MappingTreeModal
          open={treeModalOpen}
          onCloseAction={() => {
            setTreeModalOpen(false);
            setCurrentUnmatched(null);
            setSelectedMapping(null);
          }}
          chapterId={currentUnmatched?.chapter_id || unmatchedChapterId}
          chapterName={currentUnmatched?.chapter_name || unmatchedChapterName}
          onSelectConceptAction={(concept, subtopic, topic) => {
            setSelectedMapping({ concept, subtopic, topic });
          }}
        />
        {/* Save button and info */}
        {selectedMapping && currentUnmatched && (
          <div className="absolute bottom-0 left-0 w-full bg-gray-50 border-t border-gray-200 p-4 flex flex-col gap-2">
            <div className="text-xs text-gray-700 mb-2">
              <b>Selected Concept:</b> {selectedMapping.concept?.title || '—'}<br/>
              <b>Subtopic:</b> {selectedMapping.subtopic?.title || '—'}<br/>
              <b>Topic:</b> {selectedMapping.topic?.title || '—'}
            </div>
            <button
              className="w-full px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
              onClick={async () => {
                // Call API to save mapping for currentUnmatched.id
                const resp = await fetch("/api/pyp/manual-map", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    queryId: currentUnmatched.id,
                    chapterId: currentUnmatched.chapter_id,
                    topicId: selectedMapping.topic?.id || null,
                    subtopicId: selectedMapping.subtopic?.id || null,
                    conceptId: selectedMapping.concept?.id || null,
                  }),
                });
                if (resp.ok) {
                  setMappedUnmatched((prev) => ({ ...prev, [currentUnmatched.id]: true }));
                  setExpandedUnmatched((prev) => ({ ...prev, [currentUnmatched.id]: false }));
                  setTreeModalOpen(false);
                  setCurrentUnmatched(null);
                  setSelectedMapping(null);
                  // Refresh unmatched list by calling remap API again
                  setRemapLoading(true);
                  try {
                    const remapResp = await fetch("/api/pyp/remap-old-mappings-exam-topic-index", { method: "POST" });
                    const remapJson = await remapResp.json();
                    setRemapResult(remapJson);
                  } catch (e) {}
                  setRemapLoading(false);
                } else {
                  const err = await resp.json();
                  alert("Failed to save mapping: " + (err.error || "Unknown error"));
                }
              }}
            >
              Save Mapping
            </button>
          </div>
        )}
      </div>
    </div>
  );
// ...existing code...
}
