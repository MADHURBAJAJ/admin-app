"use client";

import { useEffect, useState, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import ContentTabs from "@/modules/chapter-resources/components/ContentTabs";
import { getHierarchyByChapter } from "@/modules/chapter-resources/services/getHierarchyByChapter";
import { buildAIContext } from "@/modules/chapter-resources/utils/buildAIContext";

export default function ContentPageClient() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const chapterId = searchParams.get("chapter_id");

  const [refreshFlag, setRefreshFlag] = useState(false);
  const [chapter, setChapter] = useState<any>(null);
  const [contents, setContents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [showFinder, setShowFinder] = useState(false);
  const [finderUrl, setFinderUrl] = useState<string | null>(null);
  const [showVideoAddedOverlay, setShowVideoAddedOverlay] = useState(false);

  const [hierarchy, setHierarchy] = useState<any>(null);

  const aiContext = buildAIContext(hierarchy);

  /* ---------------- Fetch Chapter ---------------- */
  useEffect(() => {
    if (!chapterId) return;

    supabase
      .from("chapters")
      .select("*")
      .eq("id", chapterId)
      .single()
      .then(({ data }) => setChapter(data));
  }, [chapterId]);

  /* ---------------- Fetch Contents ---------------- */
  const fetchContents = useCallback(async () => {
    if (!chapterId) return;

    setLoading(true);

    const { data } = await supabase
      .from("contents")
      .select("*")
      .eq("chapter_id", chapterId)
      .order("created_at", { ascending: false });

    setContents(data || []);
    setLoading(false);
  }, [chapterId]);

  useEffect(() => {
    fetchContents();
  }, [fetchContents]);

  /* ---------------- Fetch Hierarchy ---------------- */
  useEffect(() => {
    if (!chapterId) return;

    getHierarchyByChapter(chapterId).then((h) => setHierarchy(h));
  }, [chapterId]);

  /* ---------------- AI Send ---------------- */
  /* ---------------- AI Send ---------------- */
async function onAISendAction(
  purpose: string,
  prompt: string,
  selectedResources: any[],
  chapterId: string,
  saveToDb?: boolean
) {
  try {
    console.log("📤 Sending to AI:", {
      purpose,
      promptLength: prompt?.length,
      resourceCount: selectedResources?.length,
      selectedResources,
    });

    const res = await fetch("/api/ai/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        purpose,
        prompt,
        selectedResources,
        chapter_id: chapterId,
        saveToDb
      }),
    });

    const data = await res.json().catch(() => null);

    if (!res.ok) {
      console.error("❌ FULL PIPELINE ERROR:", data || res.statusText);

      return {
        result: "❌ AI Error: " + (data?.error || res.statusText),
        thread_id: null
      };
    }

    console.log("✅ AI Output:", data);

    return {
      result: data.result || data.output || JSON.stringify(data),
      thread_id: data.thread_id || null
    };

  } catch (err: any) {
    console.error("💥 Pipeline crash:", err);
    return {
      result: "❌ Unexpected AI Error: " + err.message,
      thread_id: null
    };
  }
}


  /* ---------------- Youtube Finder URL ---------------- */
  function onOpenYoutubeFinderAction() {
    const h = hierarchy;

    const url = `/youtube-finder
      ?course_id=${h?.course?.id || ""}
      &level_id=${h?.level?.id || ""}
      &group_id=${h?.group?.id || ""}
      &paper_id=${h?.paper?.id || ""}
      &subject_id=${h?.subject?.id || ""}
      &chapter_id=${chapterId || ""}
      &chapter_name=${encodeURIComponent(chapter?.chapter_name || "")}
      &context=${encodeURIComponent(aiContext)}
    `.replace(/\s+/g, "");

    setFinderUrl(url);
    setShowFinder(true);
  }

  /* ---------------- Render ---------------- */
  if (!chapterId) {
    return (
      <div className="p-6 text-center text-gray-500">
        ⚠️ No chapter selected.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-6 text-center text-gray-500">
        Loading chapter...
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between border-b pb-3">
        <div>
          <h1 className="text-2xl font-bold">{chapter?.chapter_name}</h1>
          <p className="text-sm text-gray-500">
            Manage uploaded & AI-generated chapter content
          </p>
        </div>
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft size={16} /> Back
        </Button>
      </div>

      {/* ⭐ TABS */}
      <ContentTabs
        chapterId={chapterId}
        contentId={contents?.[0]?.id ?? ""}
        refreshFlag={refreshFlag}
        refreshAction={() => {
          setRefreshFlag((prev) => !prev);
          fetchContents();
        }}
        hierarchy={hierarchy}
        onAISendAction={onAISendAction}
        onOpenYoutubeFinderAction={onOpenYoutubeFinderAction}
      />

      {/* ---------------- YouTube Finder Modal ---------------- */}
      {showFinder && finderUrl && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-[90%] h-[85%] overflow-hidden relative">
            <button
              onClick={() => {
                setShowFinder(false);
                toast.success("🎥 YouTube video added!");
                setShowVideoAddedOverlay(false);
                fetchContents();
              }}
              className="absolute top-3 right-3 bg-gray-800 text-white px-3 py-1 rounded-full text-sm z-10"
            >
              ✖ Close
            </button>

            {showVideoAddedOverlay && (
              <div className="absolute inset-0 bg-white/80 flex flex-col items-center justify-center z-20">
                <div className="bg-green-500 text-white rounded-full p-6 mb-3">
                  ✅
                </div>
                <p className="text-xl font-semibold">
                  Video Added Successfully!
                </p>
              </div>
            )}

            <iframe src={finderUrl} className="w-full h-full border-none" />
          </div>
        </div>
      )}
    </div>
  );
}
