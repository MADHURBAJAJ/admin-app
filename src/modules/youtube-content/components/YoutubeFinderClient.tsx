"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";



/* -------------------- helpers -------------------- */
function formatViews(num: number) {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M views`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K views`;
  return `${num} views`;
}
function timeAgo(dateString: string) {
  const diff = Date.now() - new Date(dateString).getTime();
  const years = diff / (1000 * 60 * 60 * 24 * 365);
  if (years >= 1) return `${Math.floor(years)} year${years > 1 ? "s" : ""} ago`;
  const months = diff / (1000 * 60 * 60 * 24 * 30);
  if (months >= 1) return `${Math.floor(months)} month${months > 1 ? "s" : ""} ago`;
  const days = diff / (1000 * 60 * 60 * 24);
  return `${Math.floor(days)} day${days > 1 ? "s" : ""} ago`;
}
// safe helpers
const safePostMessage = (payload: any) => {
  try {
    if (typeof window !== "undefined" && window.opener && "postMessage" in window.opener) {
      window.opener.postMessage(payload, "*");
    }
  } catch { /* no-op */ }
};

const safeToLocaleDate = (iso?: string) => {
  try {
    return iso ? new Date(iso).toLocaleDateString() : "";
  } catch {
    return "";
  }
};

const isShortVideo = (title: string, durationSeconds?: number) => {
  const t = title?.toLowerCase() || "";
  if (t.includes("#shorts") || t.includes("shorts/")) return true;
  if (typeof durationSeconds === "number" && durationSeconds > 0 && durationSeconds <= 90) return true;
  return false;
};

/* -------------------- main component -------------------- */
export default function YouTubeFinderPage() {
  const searchParams = useSearchParams();

  // 🧭 Context (sent from Manage Content page)
  const courseId = searchParams.get("course_id");
  const levelId = searchParams.get("level_id");
  const groupId = searchParams.get("group_id");
  const paperId = searchParams.get("paper_id");
  const subjectId = searchParams.get("subject_id");
  const chapterId = searchParams.get("chapter_id");

  // 🧠 AI Context
  const aiContext = searchParams.get("context") || "";
  console.log("🧠 AI CONTEXT RECEIVED:", aiContext);

  
  console.log("🎬 YOUTUBE FINDER CONTEXT DEBUG");
console.log("chapter_name param:", searchParams.get("chapter_name"));
console.log("course_id:", courseId);
console.log("level_id:", levelId);
console.log("group_id:", groupId);
console.log("paper_id:", paperId);
console.log("subject_id:", subjectId);
console.log("chapter_id:", chapterId);



  const [chapterName, setChapterName] = useState("");
  const [channelUrl, setChannelUrl] = useState("");
  const [smartMode, setSmartMode] = useState(true);
  const [videos, setVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // For modal fallback if no context
  const [showModal, setShowModal] = useState(false);
  const [courses, setCourses] = useState<any[]>([]);
  const [levels, setlevels] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [chapters, setChapters] = useState<any[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<string>("");
  const [selectedlevel, setSelectedlevel] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState<string>("");
  const [selectedChapter, setSelectedChapter] = useState<string>("");
  const [showAddedOverlay, setShowAddedOverlay] = useState(false);
  const [addedVideoIds, setAddedVideoIds] = useState<string[]>([]);


  /* ✅ Auto-fetch chapter name if context present */
  useEffect(() => {
  const fetchChapterName = async () => {
    const directName = searchParams.get("chapter_name");

    if (directName) {
      const decoded = decodeURIComponent(directName);
      setChapterName(decoded);

      // 🧠 Auto-trigger search if a chapter name is found
      console.log("⚡ Auto-search triggered for:", decoded);
      setTimeout(() => {
        handleSearch(); // 👈 run search automatically
      
      }, 500);
      return;
    }

    // fallback: if no name in URL, query by chapter_id
    if (!chapterId) {
      const { data } = await supabase.from("courses").select("id, course_name");
      setCourses(data || []);
      return;
    }

    const { data, error } = await supabase
      .from("chapters")
      .select("chapter_name")
      .eq("id", chapterId)
      .single();

    if (!error && data) {
      setChapterName(data.chapter_name || "");

      // 🧠 also auto-search if found via DB
      setTimeout(() => {
        handleSearch();
      }, 500);
    }
  };

  fetchChapterName();
}, [chapterId, searchParams]);

/* 🧠 Auto-search when chapter_name is present in URL */
useEffect(() => {
  const chName = searchParams.get("chapter_name");
  if (chName) {
    console.log("⚡ Auto-search triggered for:", chName);
    setChapterName(decodeURIComponent(chName));

    // wait for state to update before running handleSearch
    setTimeout(() => {
      console.log("🔁 Auto-running handleSearch after 1s delay...");
      handleSearch();
    }, 1000);
  }
}, [searchParams]);




  /* 🔹 Hierarchy Dropdown logic for fallback modal */
  const handleCourseChange = async (course_id: string) => {
    setSelectedCourse(course_id);
    setSelectedSubject("");
    setSelectedChapter("");
    const { data } = await supabase
      .from("subjects")
      .select("id, subject_name")
      .eq("course_id", course_id);
    setSubjects(data || []);
  };

  const handleSubjectChange = async (subject_id: string) => {
    setSelectedSubject(subject_id);
    setSelectedChapter("");
    const { data } = await supabase
      .from("chapters")
      .select("id, chapter_name")
      .eq("subject_id", subject_id);
    setChapters(data || []);
  };

  /* 🔍 Search Handler */
  const handleSearch = async () => {
    if (!chapterName && !channelUrl) {
      toast.error("Enter at least a Chapter Name or Channel URL");
      return;
    }
    console.log("🚀 handleSearch() called with:", {
  chapterName,
  channelUrl,
  courseId,
  levelId,
  groupId,
  paperId,
  subjectId,
  chapterId
});


    try {
      setLoading(true);
      setVideos([]);

      const res = await fetch(`/api/youtube-content/search?smart=${smartMode}`, {

        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelUrl,
          chapterName,
          course_id: courseId,
          level_id: levelId,
          group_id: groupId,
          paper_id: paperId,
          subject_id: subjectId,
          chapter_id: chapterId,
          ai_context: aiContext,   // <------ NEW
        }),

      });

      if (!res.ok) {
        const text = await res.text();
        console.error("API Error:", text);
        toast.error("Search failed");
        return;
      }

      const result = await res.json();

      // 🔹 Filter out Shorts & >4-year-old videos
      const filtered = (result.videos || []).filter((v: any) => {
        const ageYears =
          (Date.now() - new Date(v.publishedAt).getTime()) /
          (1000 * 60 * 60 * 24 * 365);
        const title = v.title.toLowerCase();
        return !title.includes("#shorts") && !title.includes("shorts/") && ageYears < 4;
      });

      setVideos(filtered);
      toast[filtered.length ? "success" : "info"](
        filtered.length ? `Found ${filtered.length} videos` : "No recent videos found"
      );
    } catch (err: any) {
      console.error("Search error:", err);
      toast.error("Error: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  /* ➕ Add to Chapter (auto or via modal) */
  const addToChapter = async (video: any) => {
  try {
    
    // Helper: convert "" or undefined → null
    const clean = (v: any) => (v === "" || v === undefined ? null : v);

    const payload = {
      course_id: clean(courseId || selectedCourse),
      level_id: clean(levelId),
      group_id: clean(groupId),
      paper_id: clean(paperId),
      subject_id: clean(subjectId || selectedSubject),
      chapter_id: clean(chapterId || selectedChapter),
      content_type: "youtube",
      title: video.title,
      youtube_url: video.url,
      teacher_name: video.channelTitle,
      
    };

    console.log("🧾 Insert payload:", payload);

    const { error } = await supabase.from("contents").insert([payload]);
    if (error) throw error;

    toast.success(`Added “${video.title}” successfully`);
    safePostMessage({ type: "CONTENT_ADDED", chapterId: payload.chapter_id });
    setShowAddedOverlay(true);
    setAddedVideoIds((prev) => [...prev, video.videoId]); // 🆕 fade this video
    setTimeout(() => setShowAddedOverlay(false), 1500); // hides after 1.5 s
    // ✅  Auto-fetch transcript
try {
  const { data: insertedRow } = await supabase
    .from("contents")
    .select("id, youtube_url")
    .eq("chapter_id", payload.chapter_id)
    .eq("youtube_url", payload.youtube_url)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  if (insertedRow?.id && insertedRow?.youtube_url) {
    fetch("/api/youtube-content/fetch-transcript", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        youtube_url: insertedRow.youtube_url,
        content_id: insertedRow.id,
      }),
    });
  }
} catch (err) {
  console.error("Transcript auto-fetch error:", err);
}

  } catch (err: any) {
    console.error("❌ Error adding video:", err);
    toast.error(err?.message || "Failed to add video");
  }
};


  /* -------------------- UI -------------------- */
  return (
    <div className="p-4 md:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">🎥 YouTube Finder</h1>
          <p className="text-sm text-gray-500">
            Search educational videos & attach them directly to chapters.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-600 border px-2 py-1 rounded-md shadow-sm bg-white">
          <input
            type="checkbox"
            checked={smartMode}
            onChange={(e) => setSmartMode(e.target.checked)}
            className="accent-purple-600"
          />
          Smart Mode (AI Search)
        </label>
      </div>

      {/* Search Inputs */}
      <div className="flex flex-col md:flex-row gap-3 items-center">
        <Input
          placeholder="YouTube Channel URL (optional)"
          value={channelUrl}
          onChange={(e) => setChannelUrl(e.target.value)}
          className="flex-1"
        />
        <Input
          placeholder="Chapter Name"
          value={chapterName}
          onChange={(e) => setChapterName(e.target.value)}
          className="flex-1"
        />
        <Button
          onClick={handleSearch}
          disabled={loading}
          className="bg-linear-to-r from-indigo-500 to-purple-500 text-white px-6"
        >
          {loading ? "Searching..." : "Search"}
        </Button>
      </div>

      {/* Results */}
      {videos.length > 0 && (
        <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 mt-4">
          {videos.map((v, idx) => (
            <div
    key={v.videoId || idx}
    className={`border rounded-xl overflow-hidden shadow-sm transition flex flex-col
      ${addedVideoIds.includes(v.videoId)
        ? "bg-gray-100 opacity-50 pointer-events-none" // 🩶 fade & disable after added
        : "bg-white hover:shadow-md"}`}
  >
              {/* Thumbnail */}
    <div className="relative">
      <img
        src={v.thumbnail}
        alt={v.title}
        className="w-full aspect-video object-cover"
      />
      <span className="absolute bottom-1 right-1 bg-black/70 text-white text-xs px-1.5 py-0.5 rounded">
        {v.duration || "00:00"}
      </span>
    </div>

    {/* Info */}
    <div className="p-3 flex-1 flex flex-col justify-between">
      <div>
        <p className="font-medium text-sm mb-1 line-clamp-2">{v.title}</p>
        <p className="text-xs text-gray-500 mb-1">{v.channelTitle}</p>
        <div className="text-xs text-gray-400 flex items-center gap-1">
          <span>{formatViews(v.viewCount)}</span>
          <span>•</span>
          <span>{safeToLocaleDate(v.publishedAt)}</span>
        </div>
      </div>

      {/* Buttons */}
      <div className="flex gap-2 mt-3">
        <a
          href={v.url}
          target="_blank"
          className="text-xs text-blue-600 underline"
        >
          Watch
        </a>
        <Button
          size="sm"
          variant="outline"
          className="text-xs"
          onClick={() => addToChapter(v)}
        >
          ➕ Add
        </Button>
      </div>
    </div>
  </div>
))}

        </div>
      )}

      {!videos.length && !loading && (
        <p className="text-center text-gray-400 mt-10">
          🔍 Enter a chapter name to start finding videos.
        </p>
      )}

      {/* Modal for manual hierarchy selection */}
      {showModal && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/40 z-50">
          <div className="bg-white p-6 rounded-lg shadow-lg w-96 space-y-4">
            <h2 className="text-lg font-semibold">Select where to add the video</h2>
            <div className="space-y-3">
              <select
                className="w-full border rounded-md p-2 text-sm"
                value={selectedCourse}
                onChange={(e) => handleCourseChange(e.target.value)}
              >
                <option value="">Select Course</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.course_name}
                  </option>
                ))}
              </select>

              {subjects.length > 0 && (
                <select
                  className="w-full border rounded-md p-2 text-sm"
                  value={selectedSubject}
                  onChange={(e) => handleSubjectChange(e.target.value)}
                >
                  <option value="">Select Subject</option>
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.subject_name}
                    </option>
                  ))}
                </select>
              )}

              {chapters.length > 0 && (
                <select
                  className="w-full border rounded-md p-2 text-sm"
                  value={selectedChapter}
                  onChange={(e) => setSelectedChapter(e.target.value)}
                >
                  <option value="">Select Chapter</option>
                  {chapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.chapter_name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex justify-end gap-2 mt-4">
              <Button variant="outline" onClick={() => setShowModal(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => {
                  if (!selectedChapter)
                    return toast.info("Select a chapter first");
                  setShowModal(false);
                  toast.success("Hierarchy selected — click ➕ Add again");
                }}
                className="bg-indigo-600 text-white"
              >
                Confirm
              </Button>
            </div>
          </div>
        </div>
      )}
      {showAddedOverlay && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm z-50 animate-fade-in">
        <div className="bg-white/90 text-green-600 rounded-full p-8 shadow-2xl flex items-center justify-center text-2xl font-semibold">
        ✅ Video Added
        </div>
       </div>
      )}


    </div>
  );
}
