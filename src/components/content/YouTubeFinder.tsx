"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type YouTubeFinderProps = {
  chapterId?: string; // optional – will exist only when used inside Manage Content
  onAddedAction?: () => void; // optional callback to refresh list
};

export default function YouTubeFinder({ chapterId, onAddedAction }: YouTubeFinderProps) {
  const [query, setQuery] = useState("");
  const [videos, setVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const API_KEY = process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;

  const searchYouTube = async () => {
    if (!query.trim()) return toast.error("Enter a search term");
    setLoading(true);
    try {
      const res = await fetch(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=8&q=${encodeURIComponent(
          query
        )}&key=${API_KEY}`
      );
      const data = await res.json();
      setVideos(data.items || []);
    } catch (err) {
      console.error(err);
      toast.error("YouTube search failed");
    } finally {
      setLoading(false);
    }
  };
   
   const addToChapter = async (video: any) => {
  if (!chapterId) {
    toast.error("No chapter selected — cannot add to content.");
    return;
  }

  const { id, snippet } = video;

  try {
    const user = (await supabase.auth.getUser()).data.user;

    // 1️⃣ Insert YouTube resource
    const { data: inserted, error } = await supabase
      .from("contents")
      .insert([
        {
          chapter_id: chapterId,
          content_type: "youtube",
          title: snippet.title,
          description: snippet.description,
          youtube_url: `https://www.youtube.com/watch?v=${id.videoId}`,
          teacher_name: snippet.channelTitle || null,
          created_by: user?.id || null,
          transcript_status: "pending", // 🟡 mark as pending initially
        },
      ])
      .select(); // get the inserted row

    if (error) throw error;

    const newRow = inserted?.[0];
    toast.success(`✅ Added "${snippet.title}"`);

    // 2️⃣ Trigger transcript fetching
    if (newRow?.youtube_url && newRow?.id) {
      try {
        await fetch("/api/fetch-transcript", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            youtube_url: newRow.youtube_url,
            content_id: newRow.id,
          }),
        });
      } catch (err) {
        console.error("Transcript fetch failed:", err);
      }
    }

    // 3️⃣ Notify and refresh UI
    window.parent.postMessage({ type: "VIDEO_ADDED" }, "*");
    onAddedAction?.();
  } catch (err: any) {
    console.error("Error adding video:", err);
    toast.error("Failed to add video: " + err.message);
  }
};



  return (
    <div className="p-5 border rounded-xl bg-white shadow-sm space-y-4">
      <h3 className="text-lg font-semibold">🎥 YouTube Finder</h3>

      <div className="flex gap-2">
        <Input
          placeholder="Search YouTube (e.g. AS 2 Valuation of Inventory)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button onClick={searchYouTube} disabled={loading}>
          {loading ? "Searching..." : "Search"}
        </Button>
      </div>

      {videos.length > 0 && (
        <div className="grid md:grid-cols-3 gap-4 mt-4">
          {videos.map((v) => (
            <div
              key={v.id.videoId}
              className="border rounded-lg overflow-hidden shadow-sm hover:shadow-md transition bg-white"
            >
              <img
                src={v.snippet.thumbnails.medium.url}
                alt={v.snippet.title}
                className="w-full"
              />
              <div className="p-2">
                <p className="font-medium text-sm mb-1 line-clamp-2">{v.snippet.title}</p>
                <p className="text-xs text-gray-500 mb-2 line-clamp-2">
                  {v.snippet.channelTitle}
                </p>
                {chapterId ? (
                  <Button
                    onClick={() => addToChapter(v)}
                    className="w-full text-xs bg-gradient-to-r from-red-500 to-pink-500 text-white"
                  >
                    ➕ Add to Chapter
                  </Button>
                ) : (
                  <a
                    href={`https://www.youtube.com/watch?v=${v.id.videoId}`}
                    target="_blank"
                    className="text-xs text-blue-600 underline"
                  >
                    View on YouTube
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
