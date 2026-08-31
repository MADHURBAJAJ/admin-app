"use client";

import { useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import {
  Plus,
  Trash2,
  Edit,
  Save,
  X,
  ArrowLeft,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import RationalNumbersDiscoveryGame from "@/components/activities/RationalNumbersDiscoveryGame";
import RepeatingDecimalsGame from "@/components/activities/RepeatingDecimalsGame";
import EquivalentRationalNumbersGame from "@/components/activities/equivalent-fractions/EquivalentRationalNumbersGame";
import { getConceptActivities, type ActivityDeckId } from "@/components/activities/activityCatalog";

type ContentType =
  | "example"
  | "numerical"
  | "mcq"
  | "theory"
  | "note"
  | "pyq"
  | "rtp"
  | "mtp";

type SourceMode = "fresh" | "siblings" | "chapter";

export default function ConceptContentEditorClient({
  concept,
  contents,
  conceptId,
  chapterId,
}: {
  concept: any;
  contents: any[];
  conceptId: string;
  chapterId?: string;
}) {
  const [items, setItems] = useState(contents);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [newContentOpen, setNewContentOpen] = useState(false);
  const [localConcept, setLocalConcept] = useState(concept);
  const [explanationLoading, setExplanationLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"content" | "activities">("content");
  const [selectedActivity, setSelectedActivity] = useState({ label: "Fraction patterns", step: 0, revision: 0 });
  const [activityDeck, setActivityDeck] = useState<ActivityDeckId>("rational");
  const activitySlideRef = useRef<HTMLDivElement | null>(null);
 


  // Form for ADD popup
  const [form, setForm] = useState<{
    content_type: ContentType;
    generate_as: ContentType;
    question: string;
    full_solution: string;
    difficulty: number;
    count: number;
    source_mode: SourceMode;
  }>({
    content_type: "example",
    generate_as: "example",
    question: "",
    full_solution: "",
    difficulty: 2,
    count: 1,
    source_mode: "fresh",
  });

  // Simple quick add (blank item, no AI)
  const quickAdd = async (type: ContentType) => {
    const newItem = {
      content_type: type,
      question: "",
      mcq_options: [],
      final_answer: "",
      full_solution: "",
      solution_steps: [],
      hints: [],
      difficulty: 1,
      source: "",
      exam_year: null,
      exam_attempt: null,
      tags: [],
      concept_id: conceptId,
      order_index: items.length + 1,
    };

    const { data, error } = await supabase
      .from("concept_contents")
      .insert(newItem)
      .select("*")
      .single();

    if (error) {
      alert("Error adding content");
      console.error(error);
      return;
    }

    setItems([...items, data]);
  };

  const handleCreate = async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from("concept_contents")
      .insert({
        content_type: form.content_type,
        question: form.question,
        mcq_options: [],
        final_answer: "",
        full_solution: form.full_solution,
        solution_steps: [],
        hints: [],
        difficulty: form.difficulty,
        source: "",
        exam_year: null,
        exam_attempt: null,
        tags: [],
        concept_id: conceptId,
        order_index: items.length + 1,
      })
      .select("*")
      .single();

    setLoading(false);

    if (error) {
      alert("Error adding content");
      console.error(error);
      return;
    }

    setItems([...items, data]);
    setNewContentOpen(false);

    // reset form
    setForm({
      content_type: "example",
      generate_as: "example",
      question: "",
      full_solution: "",
      difficulty: 2,
      count: 1,
      source_mode: "fresh",
    });
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this content item?")) return;

    await supabase.from("concept_contents").delete().eq("id", id);
    setItems(items.filter((i) => i.id !== id));
  };

  const saveEdit = async (id: string) => {
    const item = items.find((i) => i.id === id);
    if (!item) return;

    const { error } = await supabase
      .from("concept_contents")
      .update({
        question: item.question,
        full_solution: item.full_solution,
        difficulty: item.difficulty ?? 2,
      })
      .eq("id", id);

    if (error) {
      alert("Error saving");
      console.error(error);
      return;
    }

    setEditingId(null);
  };

  // 🔥 AI Generate for ADD popup
  const handleAIGenerateAdd = async () => {
    if (form.content_type !== form.generate_as) {
      alert("Content type and AI Generate As must match.");
      return;
    }

    try {
      setAiLoading(true);

      const res = await fetch("/api/concept-ai/generate", {
        method: "POST",
        body: JSON.stringify({
          conceptId,
          chapterId,
          contentType: form.content_type,
          generateAs: form.generate_as,
          count: form.count,
          difficulty: form.difficulty,
          sourceMode: form.source_mode,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        console.error(json);
        alert(json.error || "AI generation failed.");
        setAiLoading(false);
        return;
      }

      const itemsFromAI = json.items as any[];

      if (!itemsFromAI.length) {
        alert("AI returned no items.");
        setAiLoading(false);
        return;
      }

      // For ADD popup: if multiple, we directly insert all into DB.
      const toInsert = itemsFromAI.map((it, idx) => ({
        content_type: it.content_type || form.content_type,
        question: it.question || "",
        mcq_options: it.options || [],
        final_answer: it.final_answer || "",
        full_solution: it.full_solution || "",
        solution_steps: it.solution_steps || [],
        hints: [],
        difficulty: form.difficulty,
        source: it.source_label || "",
        exam_year: null,
        exam_attempt: null,
        tags: [],
        concept_id: conceptId,
        order_index: items.length + 1 + idx,
      }));

      const { data, error } = await supabase
        .from("concept_contents")
        .insert(toInsert)
        .select("*");

      if (error) {
        console.error(error);
        alert("Error inserting AI-generated content.");
      } else if (data) {
        setItems([...items, ...(data as any[])]);
        setNewContentOpen(false);
      }
    } catch (err) {
      console.error(err);
      alert("AI generation error.");
    } finally {
      setAiLoading(false);
    }
  };

  // 🔥 AI Generate for EDIT (always 1 item, re-write)
  const handleAIGenerateEdit = async (c: any, sourceMode: SourceMode) => {
    try {
      setAiLoading(true);

      const res = await fetch("/api/concept-ai/generate", {
        method: "POST",
        body: JSON.stringify({
          conceptId,
          chapterId,
          contentType: c.content_type,
          generateAs: c.content_type,
          count: 1,
          difficulty: c.difficulty ?? 2,
          sourceMode,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        console.error(json);
        alert(json.error || "AI generation failed.");
        setAiLoading(false);
        return;
      }

      const itemsFromAI = json.items as any[];
      if (!itemsFromAI.length) {
        alert("AI returned no items.");
        setAiLoading(false);
        return;
      }

      const first = itemsFromAI[0];

      setItems((prev) =>
        prev.map((i) =>
          i.id === c.id
            ? {
                ...i,
                question: first.question || i.question,
                full_solution: first.full_solution || i.full_solution,
                final_answer: first.final_answer || i.final_answer,
                solution_steps: first.solution_steps || i.solution_steps,
              }
            : i
        )
      );
    } catch (err) {
      console.error(err);
      alert("AI generation error.");
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">{localConcept.title}</h2>
          <p className="text-sm text-gray-500">{localConcept.summary}</p>
          
          {/* EXPLANATION EDITOR */}
<div className="mt-4">
  <label className="block text-sm font-medium text-gray-700 mb-1">
    Concept Explanation
  </label>

  <textarea
  className="border p-2 rounded text-sm resize-x resize-y min-w-[300px] max-w-full"
  style={{ width: "600px" }}   // default width but resizable
  rows={6}
  value={localConcept.explanation ?? ""}
  onChange={(e) =>
    setLocalConcept((prev: any) => ({
      ...prev,
      explanation: e.target.value,
    }))
  }
  onBlur={async (e) => {
    const newExplanation = e.target.value;

    await supabase
      .from("chapter_tree")
      .update({ explanation: newExplanation })
      .eq("id", conceptId);
  }}
  placeholder="Write full concept explanation here..."
/>


{/* AI: Generate Explanation */}
<div className="mt-2 flex items-center gap-2">
  <button
    type="button"
    disabled={explanationLoading}
    onClick={async () => {
      try {
        setExplanationLoading(true);

        const res = await fetch(
          "/api/concept-ai/explanation",
          {
            method: "POST",
            body: JSON.stringify({ conceptId, chapterId }),
          }
        );

        const json = await res.json();

        if (!res.ok) {
          console.error(json);
          alert(json.error || "AI generation failed");
          return;
        }

        const aiText: string = json.explanation ?? "";

        // Save to DB
        const { error } = await supabase
          .from("chapter_tree")
          .update({ explanation: aiText })
          .eq("id", conceptId);

        if (error) {
          console.error(error);
          alert("Error saving AI explanation");
          return;
        }

        // Update UI instantly
        setLocalConcept((prev: any) => ({
          ...prev,
          explanation: aiText,
        }));
      } catch (err) {
        console.error(err);
        alert("AI request failed");
      } finally {
        setExplanationLoading(false);
      }
    }}
    className="px-3 py-1.5 bg-yellow-100 text-yellow-800 rounded-full text-xs 
               flex items-center gap-2 hover:bg-yellow-200 disabled:opacity-60"
  >
    {explanationLoading ? (
      <span
        className="inline-block h-4 w-4 border-2 border-yellow-700 
                   border-t-transparent rounded-full animate-spin"
      />
    ) : (
      <Sparkles size={14} />
    )}

    {explanationLoading ? "Generating..." : "Generate with AI"}
  </button>
</div>

</div>



        </div>
        

      

        <Link
          href={`/tree?chapter_id=${chapterId}`}
          className="flex items-center gap-1 text-gray-600 hover:text-black"
        >
          <ArrowLeft size={16} /> Back to Tree
        </Link>
      </div>

      <div className="flex gap-1 rounded-xl border bg-gray-50 p-1">
        <button
          type="button"
          onClick={() => setActiveTab("content")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${activeTab === "content" ? "bg-white text-indigo-700 shadow-sm" : "text-gray-600 hover:text-gray-900"}`}
        >
          Content
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("activities")}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${activeTab === "activities" ? "bg-white text-indigo-700 shadow-sm" : "text-gray-600 hover:text-gray-900"}`}
        >
          Activities
        </button>
      </div>

      {activeTab === "content" ? (
        <>

      {/* ADD CONTENT BAR (INLINE) */}
      <div className="flex flex-wrap items-center gap-2 mt-2">
        <button
          onClick={() => setNewContentOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-full 
                     bg-gradient-to-r from-indigo-500 to-purple-500 
                     text-white text-sm font-medium shadow-sm
                     hover:shadow-md hover:scale-[1.03] active:scale-[0.97]
                     transition-all duration-200 whitespace-nowrap"
        >
          <Plus size={16} className="opacity-90" />
          Add Content
        </button>

        {[
          { type: "example", label: "Example" },
          { type: "numerical", label: "Numerical" },
          { type: "mcq", label: "MCQ" },
          { type: "theory", label: "Theory" },
          { type: "note", label: "Note" },
          { type: "pyq", label: "PYQ" },
          { type: "rtp", label: "RTP" },
          { type: "mtp", label: "MTP" },
        ].map((btn) => (
          <button
            key={btn.type}
            onClick={() => quickAdd(btn.type as ContentType)}
            className="px-3 py-1.5 rounded-full bg-purple-100 text-purple-700 text-xs font-medium 
                       hover:bg-purple-200 transition shadow-sm whitespace-nowrap"
          >
            + {btn.label}
          </button>
        ))}
      </div>

      {/* LIST */}
      <div className="space-y-4 mt-4">
        {items.map((c) => (
          <div
            key={c.id}
            className="border rounded-md p-4 bg-white shadow-sm"
          >
            {editingId === c.id ? (
              <>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs uppercase text-gray-500">
                    {c.content_type}
                  </span>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-gray-500">Difficulty:</span>
                    <select
                      className="border rounded px-2 py-1 text-xs"
                      value={c.difficulty ?? 2}
                      onChange={(e) => {
                        const val = Number(e.target.value) || 2;
                        setItems((prev) =>
                          prev.map((i) =>
                            i.id === c.id ? { ...i, difficulty: val } : i
                          )
                        );
                      }}
                    >
                      <option value={1}>Easy</option>
                      <option value={2}>Moderate</option>
                      <option value={3}>Hard</option>
                    </select>
                  </div>
                </div>

                <textarea
                  className="border p-2 rounded w-full text-sm"
                  value={c.question || ""}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((i) =>
                        i.id === c.id
                          ? { ...i, question: e.target.value }
                          : i
                      )
                    )
                  }
                  placeholder="Question"
                />

                <textarea
                  className="border p-2 rounded w-full text-sm mt-2"
                  value={c.full_solution || ""}
                  onChange={(e) =>
                    setItems((prev) =>
                      prev.map((i) =>
                        i.id === c.id
                          ? { ...i, full_solution: e.target.value }
                          : i
                      )
                    )
                  }
                  placeholder="Full solution (ICAI-style Markdown)"
                  rows={5}
                />

                <div className="flex items-center gap-2 mt-3 flex-wrap">
                  <button
                    onClick={() => saveEdit(c.id)}
                    className="px-4 py-1.5 bg-green-500 text-white rounded-full text-xs"
                  >
                    Save
                  </button>

                  <button
                    onClick={() => setEditingId(null)}
                    className="px-4 py-1.5 bg-gray-200 text-gray-700 rounded-full text-xs"
                  >
                    Cancel
                  </button>

                  {/* AI GENERATE (EDIT) */}
                  <button
                    disabled={aiLoading}
                    onClick={() => handleAIGenerateEdit(c, "siblings")}
                    className="flex items-center gap-1 px-3 py-1.5 bg-yellow-100 
                               text-yellow-800 rounded-full text-xs hover:bg-yellow-200"
                  >
                    <Sparkles size={14} />
                    {aiLoading ? "Generating..." : "AI Generate (siblings)"}
                  </button>

                  <button
                    disabled={aiLoading}
                    onClick={() => handleAIGenerateEdit(c, "fresh")}
                    className="flex items-center gap-1 px-3 py-1.5 bg-yellow-50 
                               text-yellow-700 rounded-full text-xs hover:bg-yellow-100"
                  >
                    <Sparkles size={14} />
                    {aiLoading ? "Generating..." : "AI Fresh"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase text-gray-500">
                    {c.content_type}
                  </p>
                  <p className="text-xs text-gray-400">
                    Difficulty:{" "}
                    {c.difficulty === 1
                      ? "Easy"
                      : c.difficulty === 3
                      ? "Hard"
                      : "Moderate"}
                  </p>
                </div>

                <p className="font-medium mt-1">{c.question}</p>

                <div className="flex gap-2 mt-3 flex-wrap">
                  <button
                    onClick={() => setEditingId(c.id)}
                    className="px-3 py-1.5 bg-blue-100 text-blue-700 
                               rounded-full text-xs hover:bg-blue-200"
                  >
                    Edit
                  </button>

                  <button
                    onClick={() => handleDelete(c.id)}
                    className="px-3 py-1.5 bg-red-100 text-red-700 
                               rounded-full text-xs hover:bg-red-200 flex items-center gap-1"
                  >
                    <Trash2 size={12} />
                    Delete
                  </button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      {/* NEW CONTENT POPUP */}
      {newContentOpen && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg space-y-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-lg font-semibold">Add Content</h3>
              <button
                onClick={() => setNewContentOpen(false)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content Type */}
            <div className="space-y-1 text-sm">
              <label className="font-medium">Content Type</label>
              <select
                className="border p-2 rounded w-full text-sm"
                value={form.content_type}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    content_type: e.target.value as ContentType,
                  }))
                }
              >
                <option value="example">Example</option>
                <option value="numerical">Numerical</option>
                <option value="mcq">MCQ</option>
                <option value="theory">Theory</option>
                <option value="note">Note</option>
                <option value="pyq">PYQ</option>
                <option value="rtp">RTP</option>
                <option value="mtp">MTP</option>
              </select>
            </div>

            {/* AI Generate As */}
            <div className="space-y-1 text-sm">
              <label className="font-medium">AI Generate As</label>
              <select
                className="border p-2 rounded w-full text-sm"
                value={form.generate_as}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    generate_as: e.target.value as ContentType,
                  }))
                }
              >
                <option value="example">Example</option>
                <option value="numerical">Numerical</option>
                <option value="mcq">MCQ</option>
                <option value="theory">Theory</option>
                <option value="note">Note</option>
                <option value="pyq">PYQ</option>
                <option value="rtp">RTP</option>
                <option value="mtp">MTP</option>
              </select>
              <p className="text-[11px] text-gray-500">
                Type must match "Content Type" for AI to run.
              </p>
            </div>

            {/* Difficulty + Count + Source Mode */}
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div className="space-y-1">
                <label className="font-medium">Difficulty</label>
                <select
                  className="border p-2 rounded w-full text-sm"
                  value={form.difficulty}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      difficulty: Number(e.target.value) || 2,
                    }))
                  }
                >
                  <option value={1}>Easy</option>
                  <option value={2}>Moderate</option>
                  <option value={3}>Hard</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="font-medium"># Items</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  className="border p-2 rounded w-full text-sm"
                  value={form.count}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      count: Number(e.target.value) || 1,
                    }))
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="font-medium">Based on</label>
                <select
                  className="border p-2 rounded w-full text-sm"
                  value={form.source_mode}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      source_mode: e.target.value as SourceMode,
                    }))
                  }
                >
                  <option value="fresh">Fresh</option>
                  <option value="siblings">Sibling Concepts</option>
                  <option value="chapter">Entire Chapter</option>
                </select>
              </div>
            </div>

            <textarea
              className="border p-2 rounded w-full text-sm"
              placeholder="Question (optional, AI can overwrite)"
              value={form.question}
              onChange={(e) =>
                setForm((f) => ({ ...f, question: e.target.value }))
              }
            />

            <textarea
              className="border p-2 rounded w-full text-sm"
              placeholder="Full Solution (optional, AI can overwrite)"
              value={form.full_solution}
              onChange={(e) =>
                setForm((f) => ({ ...f, full_solution: e.target.value }))
              }
              rows={5}
            />

            <div className="flex flex-wrap gap-2 justify-between mt-2">
              <button
                disabled={aiLoading}
                onClick={handleAIGenerateAdd}
                className="flex items-center gap-2 bg-yellow-100 text-yellow-800 px-4 py-2 rounded-full hover:bg-yellow-200 text-sm"
              >
                <Sparkles size={16} />
                {aiLoading ? "Generating..." : "Generate with AI"}
              </button>

              <div className="flex gap-2">
                <button
                  disabled={loading}
                  onClick={handleCreate}
                  className="bg-green-600 text-white px-4 py-2 rounded-md text-sm"
                >
                  {loading ? "Saving..." : "Save"}
                </button>

                <button
                  onClick={() => setNewContentOpen(false)}
                  className="bg-gray-200 text-gray-800 px-4 py-2 rounded-md text-sm"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </>
      ) : /rational\s+numbers?/i.test(String(localConcept.title || "")) ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {getConceptActivities(String(localConcept.title || "")).map((activity, index) => {
              const activeClasses = activity.accent === "violet" ? "border-violet-500 bg-violet-50" : activity.accent === "amber" ? "border-amber-500 bg-amber-50" : "border-cyan-500 bg-cyan-50";
              const labelClasses = activity.accent === "violet" ? "text-violet-700" : activity.accent === "amber" ? "text-amber-700" : "text-cyan-700";
              return <button key={activity.id} type="button" onClick={() => setActivityDeck(activity.id)} className={`rounded-2xl border-2 p-5 text-left transition ${activityDeck === activity.id ? `${activeClasses} shadow-sm` : "border-gray-200 bg-white hover:border-gray-400"}`}>
                <p className={`text-xs font-bold uppercase tracking-wider ${labelClasses}`}>Activity deck {index + 1}</p>
                <h3 className="mt-1 font-bold text-slate-950">{activity.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{activity.description}</p>
              </button>;
            })}
          </div>

          {activityDeck === "rational" ? <>
          <div className="rounded-2xl border border-cyan-200 bg-cyan-50 p-5">
            <h3 className="font-semibold text-cyan-950">Rational Numbers discovery slides</h3>
            <p className="mt-1 text-sm text-cyan-800">Choose a slide:</p>
            <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-cyan-900">
              {getConceptActivities(String(localConcept.title || "")).find((activity) => activity.id === "rational")?.slides?.map((activity) => (
                <button
                  type="button"
                  key={activity.label}
                  onClick={() => {
                    setSelectedActivity((current) => ({
                      ...activity,
                      revision: current.revision + 1,
                    }));
                    window.setTimeout(() => activitySlideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
                  }}
                  className={`rounded-full border px-3 py-1.5 transition ${selectedActivity.label === activity.label ? "border-cyan-600 bg-cyan-600 text-white shadow-sm" : "border-cyan-200 bg-white hover:border-cyan-400 hover:bg-cyan-100"}`}
                >
                  {activity.label}
                </button>
              ))}
            </div>
          </div>
          <div ref={activitySlideRef} className="scroll-mt-4">
            <RationalNumbersDiscoveryGame
              key={`${selectedActivity.step}-${selectedActivity.revision}`}
              initialStep={selectedActivity.step}
            />
          </div>
          </> : activityDeck === "repeating" ? <RepeatingDecimalsGame /> : <EquivalentRationalNumbersGame />}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50 p-10 text-center">
          <h3 className="font-semibold text-gray-800">No activities created for this concept</h3>
          <p className="mt-2 text-sm text-gray-500">Activities added to this concept will be listed here.</p>
        </div>
      )}
    </div>
  );
}
