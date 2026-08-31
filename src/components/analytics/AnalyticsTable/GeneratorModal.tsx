"use client";

import React from "react";
import { Loader2 } from "lucide-react";
import ChapterTreeSelector from "./ChapterTreeSelector";

export interface GeneratorModalProps {
  openGenerator: any;
  chapterTree: any;
  selectedChapterTreeNodes: any[];
  setSelectedChapterTreeNodesAction: (nodes: any[]) => void;
  onCloseAction: () => void;
  onChangeAction: (updater: (prev: any) => any) => void;
  onInspectAttemptAction: (
    attempt: string,
    chapter: any,
    topic: any,
    concept: any
  ) => Promise<void>;
  onRunGenerationAction: () => Promise<void>;
  onRunGenerationWithNodeIdAction: (nodeId: string) => Promise<void>;
  onStoreGeneratedQuestionsAction: () => void;
  // This action expects a chapter_id string; it is called from the chapters list in the modal.
  onOpenChapterTreeForChapterAction: (chapterId: string) => Promise<void>;
}

export function GeneratorModal({
  openGenerator,
  chapterTree,
  selectedChapterTreeNodes,
  setSelectedChapterTreeNodesAction,
  onCloseAction,
  onChangeAction,
  onInspectAttemptAction,
  onRunGenerationAction,
  onRunGenerationWithNodeIdAction,
  onStoreGeneratedQuestionsAction,
  onOpenChapterTreeForChapterAction,
}: GeneratorModalProps) {
  const handleSet = (updater: (prev: any) => any) => {
    onChangeAction((prev: any) => (prev ? updater(prev) : prev));
  };

  const handleOpenChapterTreeForError = async () => {
    const chapterName = openGenerator.chapter?.chapter_name;
    if (!chapterName) return;
    // Only open the chapter tree modal and set the requested chapter name;
    // do not attempt a chapter_tree fetch here because we don't have a chapter_id yet.
    handleSet((prev: any) => ({
      ...prev,
      showChapterTreeModal: true,
      requestedChapterName: chapterName,
    }));
  };

  // Local state for listing chapters by paper/subject
  const [chaptersList, setChaptersList] = React.useState<any[] | null>(null);
  const [chaptersLoading, setChaptersLoading] = React.useState(false);
  const [chaptersError, setChaptersError] = React.useState<string | null>(null);
  const [loadingChapterId, setLoadingChapterId] = React.useState<string | null>(null);

  const handleListChapters = async () => {
    setChaptersError(null);
    setChaptersList(null);
    const paperId = openGenerator.requestedPaperId || null;
    const subjectId = openGenerator.requestedSubjectId || null;
    if (!paperId && !subjectId) {
      setChaptersError('No paperId or subjectId available to list chapters.');
      return;
    }
    setChaptersLoading(true);
    try {
      const res = await fetch('/api/chapters/list', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paperId, subjectId }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        setChaptersError(json?.error || 'Failed to load chapters');
      } else {
        setChaptersList(json.chapters || []);
      }
    } catch (e: any) {
      setChaptersError(e?.message || 'Network error');
    } finally {
      setChaptersLoading(false);
    }
  };

  // Auto-list chapters when the chapter-tree modal opens and we have a paper/subject id
  React.useEffect(() => {
    if (!openGenerator) return;
    if (openGenerator.showChapterTreeModal && (openGenerator.requestedPaperId || openGenerator.requestedSubjectId) && chaptersList === null && !chaptersLoading) {
      handleListChapters();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openGenerator?.showChapterTreeModal, openGenerator?.requestedPaperId, openGenerator?.requestedSubjectId]);

  if (!openGenerator) return null;

  return (
    <>
      {/* Node Picker Modal */}
      {openGenerator.showNodePicker && Array.isArray(openGenerator.possibleNodes) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-lg shadow-lg max-w-md w-full p-6">
            <div className="text-sm font-semibold mb-1">Select the correct node for question generation</div>
            <div className="text-[11px] text-gray-600 mb-3">
              If you are unsure, you can open the chapter tree for this chapter and pick the correct node there.
            </div>
            <select
              className="border rounded px-2 py-1 w-full mb-4"
              value={openGenerator.selectedNodeId || ""}
              onChange={(e) =>
                handleSet((prev: any) => ({ ...prev, selectedNodeId: e.target.value }))
              }
            >
              <option value="">-- Select a node --</option>
              {openGenerator.possibleNodes.map((node: any) => (
                <option key={node.id} value={node.id}>
                  {node.title} ({node.node_type})
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-2">
              <button
                className="px-3 py-1 rounded bg-blue-600 text-white text-xs disabled:opacity-50"
                disabled={!openGenerator.selectedNodeId}
                onClick={async () => {
                  handleSet((prev: any) => ({ ...prev, loading: true }));
                  await onRunGenerationWithNodeIdAction(openGenerator.selectedNodeId);
                }}
              >
                Use Selected Node
              </button>
              <button
                className="px-3 py-1 rounded bg-gray-200 text-gray-800 text-xs"
                onClick={() =>
                  handleSet((prev: any) => ({
                    ...prev,
                    showNodePicker: false,
                    possibleNodes: undefined,
                    selectedNodeId: undefined,
                  }))
                }
              >
                Cancel
              </button>
              <button
                className="px-3 py-1 rounded bg-white border text-xs text-blue-700 hover:bg-blue-50"
                onClick={() =>
                  handleSet((prev: any) => ({ ...prev, showChapterTreeModal: true }))
                }
              >
                Open chapter tree
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Chapter Tree Modal */}
      {openGenerator.showChapterTreeModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-lg shadow-lg max-w-5xl w-full max-h-[85vh] flex relative">
            <div className="w-1/2 border-r p-4 overflow-y-auto">
              <button
                className="absolute top-2 right-2 text-gray-500 hover:text-black"
                onClick={() =>
                  handleSet((prev: any) => ({ ...prev, showChapterTreeModal: false }))
                }
              >
                &times;
              </button>
              <div className="text-sm font-semibold mb-2">
                Select a node from the chapter tree
              </div>
              {/* If we fetched a chapters list (flat from chapters table), show it first,
                 but once a specific chapter tree is loaded (selectedChapterTreeNodes),
                 always prefer showing that tree. */}
              {chaptersLoading && <div className="text-[12px] text-gray-600 mb-2">Loading chapters…</div>}
              {chaptersError && <div className="text-[12px] text-red-600 mb-2">{chaptersError}</div>}
              {openGenerator.chapterTreeLoadError && (
                <div className="text-[12px] text-red-600 mb-2 rounded border border-red-200 bg-red-50 p-2">
                  {openGenerator.chapterTreeLoadError}
                </div>
              )}
              {openGenerator.error && (
                <div className="text-[12px] text-red-600 mb-2 rounded border border-red-200 bg-red-50 p-2">
                  {openGenerator.error}
                </div>
              )}

              {selectedChapterTreeNodes.length > 0 ? (
                <ChapterTreeSelector
                  chapterTree={selectedChapterTreeNodes}
                  selectedNodeId={openGenerator.selectedNodeId}
                  onSelect={(node: any) => {
                    console.log('[GeneratorModal] ChapterTreeSelector onSelect', { nodeId: node.id, title: node.title });
                    handleSet((prev: any) => ({ ...prev, selectedNodeId: node.id }));
                  }}
                />
              ) : Array.isArray(chaptersList) && chaptersList.length > 0 ? (
                <div className="mb-3">
                  <div className="text-[12px] font-semibold mb-1">
                    Select the database chapter that corresponds to the analytics chapter:
                  </div>
                  <div className="space-y-1 text-[12px]">
                    {chaptersList.map((c: any) => (
                      <div
                        key={c.id || c.chapter_id || c.chapter_number || c.chapter_name}
                        className="flex items-center justify-between"
                      >
                        <button
                          type="button"
                          className="text-left text-[12px] text-blue-700 hover:underline disabled:opacity-50"
                          disabled={loadingChapterId !== null}
                          onClick={async () => {
                            const chapterId = c.id || c.chapter_id || null;
                            const chapterName = c.chapter_name || c.chapter_name;
                            // Update requested chapter name for display
                            handleSet((prev: any) => ({
                              ...prev,
                              requestedChapterName: chapterName,
                              chapterTreeLoadError: null,
                            }));
                            // Ask parent (AnalyticsTable) to open this chapter's tree
                            if (chapterId) {
                              const id = chapterId.toString();
                              setLoadingChapterId(id);
                              setSelectedChapterTreeNodesAction([]);
                              try {
                                await onOpenChapterTreeForChapterAction(id);
                              } finally {
                                setLoadingChapterId(null);
                              }
                            }
                          }}
                        >
                          {c.chapter_number ? `${c.chapter_number}. ` : null}
                          {c.chapter_name || c.chapter_name}
                          {loadingChapterId === String(c.id || c.chapter_id) ? " — loading tree…" : null}
                        </button>
                        <div className="text-[11px] text-gray-500">
                          {c.id || c.chapter_id || ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <ChapterTreeSelector
                  chapterTree={chapterTree}
                  selectedNodeId={openGenerator.selectedNodeId}
                  onSelect={(node: any) => {
                    console.log('[GeneratorModal] ChapterTreeSelector onSelect', { nodeId: node.id, title: node.title });
                    handleSet((prev: any) => ({ ...prev, selectedNodeId: node.id }));
                  }}
                />
              )}
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <button
                  type="button"
                  className="px-3 py-1 rounded bg-blue-600 text-white disabled:opacity-50"
                  disabled={!openGenerator.selectedNodeId}
                  onClick={async () => {
                    const id = openGenerator.selectedNodeId;
                    if (id) {
                      await onRunGenerationWithNodeIdAction(id);
                      // After mapping and re-running generation with the chosen node,
                      // automatically close the chapter tree modal so the user can
                      // continue in the main generator with the mapped node.
                      handleSet((prev: any) => ({
                        ...prev,
                        showChapterTreeModal: false,
                      }));
                    }
                  }}
                >
                  Map selected
                </button>
                <button
                  type="button"
                  className="px-3 py-1 rounded bg-gray-200 text-gray-800"
                  onClick={() =>
                    handleSet((prev: any) => ({ ...prev, selectedNodeId: undefined }))
                  }
                >
                  Clear selection
                </button>
              </div>
            </div>
            <div className="w-1/2 p-4 overflow-y-auto bg-gray-50">
              <div className="text-sm font-semibold mb-2 truncate">
                {openGenerator.title}
              </div>
              <div className="text-xs text-gray-600 mb-3">
                Attempt: {openGenerator.selectedAttempt || openGenerator.attempts[0] || "—"}
              </div>
              <div className="text-xs text-gray-700 mb-2">
                Selected node id: {openGenerator.selectedNodeId || "none"}
              </div>
              <div className="text-xs text-gray-500 mb-2">
                Once you map a node, generation will run using that node. You can then close this panel and continue in the main generator.
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Main Generator Modal */}
      {!openGenerator.showNodePicker && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg shadow-lg max-w-lg w-full relative max-h-[70vh] flex flex-col mx-4">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
        <div className="flex flex-col">
        <span className="text-sm font-semibold text-gray-900">
          {openGenerator.title || "Generate practice questions"}
        </span>
        <span className="text-xs text-gray-500">
          Configure and run question generation for this concept.
        </span>
        </div>
        <button
        type="button"
        className="text-xs px-2 py-1 rounded border border-gray-300 bg-white hover:bg-gray-100"
        onClick={onCloseAction}
        >
        Close
        </button>
      </div>

      {/* Body */}
  <div className="flex-1 overflow-y-auto px-4 py-3 text-xs space-y-3">
        {/* Attempts selector / info */}
        <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-[11px] text-gray-700">Attempt:</span>
        <select
          className="border rounded px-2 py-1 text-[11px]"
          value={openGenerator.selectedAttempt || ""}
          onChange={(e) => {
          const value = e.target.value || null;
          handleSet((prev: any) => ({ ...prev, selectedAttempt: value }));
          if (value) {
            onInspectAttemptAction(
            value,
            openGenerator.chapter,
            openGenerator.topic,
            openGenerator.concept
            );
          }
          }}
        >
          <option value="">Select attempt</option>
          {(openGenerator.attempts || []).map((a: string) => (
          <option key={a} value={a}>
            {a}
          </option>
          ))}
        </select>
        {openGenerator.inspectLoading && (
          <span className="inline-flex items-center gap-1 text-[10px] text-gray-500">
          <Loader2 className="w-3 h-3 animate-spin" /> Inspecting…
          </span>
        )}
        </div>

  {/* Available questions (from inspect) */}
  <div className="border rounded-md p-2 bg-gray-50 max-h-40 overflow-y-auto">
        {Array.isArray(openGenerator.availableQuestions) &&
          openGenerator.availableQuestions.length > 0 && (
            <div className="flex justify-end gap-2 mb-2 text-[10px] text-gray-600">
              <button
                type="button"
                className="underline"
                onClick={() => {
                  handleSet((prev: any) => ({
                    ...prev,
                    selectedNumbers: (Array.isArray(prev.availableQuestions)
                      ? prev.availableQuestions
                      : []
                    ).map((q: any) => String(q.question_number || q.question_no)),
                  }));
                }}
              >
                Select all
              </button>
              <button
                type="button"
                className="underline"
                onClick={() => {
                  handleSet((prev: any) => ({
                    ...prev,
                    selectedNumbers: [],
                  }));
                }}
              >
                Deselect all
              </button>
            </div>
          )}
        {Array.isArray(openGenerator.availableQuestions) &&
        openGenerator.availableQuestions.length > 0 ? (
          <div className="space-y-1">
          {openGenerator.availableQuestions.map((q: any, idx: number) => {
            const num = String(q.question_number || q.question_no || idx + 1);
            const selected =
            Array.isArray(openGenerator.selectedNumbers) &&
            openGenerator.selectedNumbers.includes(num);
            return (
            <label
              key={num + idx}
              className="flex items-start gap-2 text-[11px] text-gray-800"
            >
              <input
                type="checkbox"
                className="mt-0.5 h-3 w-3"
                checked={selected}
                onChange={() => {
                handleSet((prev: any) => {
                  const current: string[] = Array.isArray(prev.selectedNumbers)
                  ? [...prev.selectedNumbers]
                  : [];
                  if (current.includes(num)) {
                  return {
                    ...prev,
                    selectedNumbers: current.filter((n) => n !== num),
                  };
                  }
                  return {
                  ...prev,
                  selectedNumbers: [...current, num],
                  };
                });
                }}
              />
              <span className="whitespace-pre-wrap">
              <b className="mr-1">Q{num}.</b> {q.text || q.question || "(Missing text)"}
              </span>
            </label>
            );
          })}
          </div>
        ) : (
          <div className="text-[11px] text-gray-500 text-center">
          No available questions loaded for this attempt yet.
          </div>
        )}
        </div>

        {/* Error message */}
        {openGenerator.error && (
        <div className="text-[11px] text-red-600 bg-red-50 border border-red-200 rounded px-2 py-1">
          {openGenerator.error}
          {openGenerator.error.includes("chapter tree") && (
          <button
            type="button"
            className="ml-2 underline"
            onClick={handleOpenChapterTreeForError}
          >
            Open chapter tree
          </button>
          )}
        </div>
        )}
      </div>

      {/* Quick refine templates + free text */}
      <div className="mt-3 border rounded-md p-2 bg-gray-50 space-y-2">
        <div className="flex flex-wrap gap-2 text-[10px] text-gray-700">
          <span className="font-semibold mr-1">Refine templates:</span>
          {[
            "Limit to this topic",
            "Generate MCQ style questions",
            "Generate numerical questions only",
            "Make questions more exam-like",
            "Ensure questions cover full topic",
          ].map((label) => (
            <button
              key={label}
              type="button"
              className="px-2 py-1 rounded border bg-white hover:bg-gray-100"
              onClick={() => {
                handleSet((prev: any) => ({
                  ...prev,
                  refineInstruction: label,
                }));
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            className="flex-1 border rounded px-2 py-1 text-[11px]"
            placeholder="Custom refine instruction (e.g. make questions slightly harder, convert to MCQ, etc.)"
            value={openGenerator.refineInstruction || ""}
            onChange={(e) =>
              handleSet((prev: any) => ({
                ...prev,
                refineInstruction: e.target.value,
              }))
            }
          />
          <button
            type="button"
            className="px-3 py-1 text-xs rounded bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-50 flex items-center gap-1"
            disabled={
              !Array.isArray(openGenerator.generated) ||
              openGenerator.generated.length === 0 ||
              !openGenerator.refineInstruction ||
              openGenerator.refineLoading
            }
            onClick={async () => {
              const instruction = openGenerator.refineInstruction;
              const questions = Array.isArray(openGenerator.generated)
                ? openGenerator.generated
                : [];
              if (!instruction || questions.length === 0) return;

              handleSet((prev: any) => ({ ...prev, refineLoading: true }));

              try {
                const res = await fetch(
                  "/api/analytics/generate-concept-practice/refine",
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      questions,
                      instruction,
                      chapter_name: openGenerator.chapter?.chapter_name || null,
                      topic_name: openGenerator.topic?.topic_name || null,
                      concept_name: openGenerator.concept?.concept_name || null,
                      attempt:
                        openGenerator.selectedAttempt ||
                        openGenerator.attempts?.[0] ||
                        null,
                    }),
                  }
                );
                const json = await res.json();
                if (!res.ok || !json?.success) {
                  handleSet((prev: any) => ({
                    ...prev,
                    refineLoading: false,
                    error:
                      json?.error ||
                      "Failed to refine questions. Please try again.",
                  }));
                } else {
                  const qs: string[] = json.questions || [];
                  handleSet((prev: any) => ({
                    ...prev,
                    refineLoading: false,
                    generated: qs,
                    storeSuccess: null,
                  }));
                }
              } catch (e: any) {
                handleSet((prev: any) => ({
                  ...prev,
                  refineLoading: false,
                  error:
                    e?.message ||
                    "Network error while refining questions.",
                }));
              }
            }}
          >
            {openGenerator.refineLoading && (
              <Loader2 className="w-3 h-3 animate-spin" />
            )}
            <span>Refine</span>
          </button>
        </div>
      </div>

      {/* Draft generated questions preview */}
      {Array.isArray(openGenerator.generated) &&
        openGenerator.generated.length > 0 && (
          <div className="mt-3 border rounded-md p-2 bg-white max-h-40 overflow-y-auto">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-semibold text-gray-800">
                Draft generated questions ({openGenerator.generated.length})
              </span>
              {openGenerator.storeSuccess && (
                <span className="text-[10px] text-green-600">
                  {openGenerator.storeSuccess}
                </span>
              )}
            </div>
            <div className="space-y-1 text-[11px] text-gray-800">
              {openGenerator.generated.map((q: string, idx: number) => (
                <div key={idx}>
                  <b className="mr-1">Q{idx + 1}.</b> {q}
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-t bg-gray-50">
        <div className="flex items-center gap-2 text-[11px] text-gray-600">
        <span>
          Selected: {Array.isArray(openGenerator.selectedNumbers)
          ? openGenerator.selectedNumbers.length
          : 0}
        </span>
        </div>
        <div className="flex items-center gap-2">
        <button
          type="button"
          className="px-3 py-1 text-xs rounded border bg-white hover:bg-gray-100"
          onClick={onCloseAction}
        >
          Cancel
        </button>
        <button
          type="button"
          className="px-3 py-1 text-xs rounded bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
          disabled={!!openGenerator.loading}
          onClick={async () => {
          await onRunGenerationAction();
          }}
        >
          {openGenerator.loading && (
          <Loader2 className="w-3 h-3 animate-spin" />
          )}
          <span>{openGenerator.loading ? "Generating…" : "Generate"}</span>
        </button>
        <button
          type="button"
          className="px-3 py-1 text-xs rounded bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 flex items-center gap-1"
          disabled={!!openGenerator.storeLoading || !Array.isArray(openGenerator.generated) || openGenerator.generated.length === 0}
          onClick={() => {
            onStoreGeneratedQuestionsAction();
          }}
        >
          {openGenerator.storeLoading && (
            <Loader2 className="w-3 h-3 animate-spin" />
          )}
          <span>{openGenerator.storeLoading ? "Saving…" : "Save"}</span>
        </button>
        </div>
      </div>
      </div>
    </div>
      )}
    </>
  );
}
