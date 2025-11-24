"use client";

import { useState } from "react";
import UploadResourceForm from "@/components/content/UploadResourceForm";
import ResourceListV2 from "@/components/content/ResourceListV2";
import AIOutputs from "@/components/content/AIOutputs";
import { Button } from "@/components/ui/button";

type ContentTabsProps = {
  chapterId: string;
  contentId: string; 
  refreshFlag: boolean;
  refreshAction: () => void;
  hierarchy: any;
  onAISendAction: any;
  onOpenYoutubeFinderAction: () => void;
};

export default function ContentTabs({
  chapterId,
  refreshFlag,
  refreshAction,
  hierarchy,
  onAISendAction,
  onOpenYoutubeFinderAction,
}: ContentTabsProps) {
  const [activeTab, setActiveTab] = useState<"upload" | "ai">("upload");

  return (
    <div className="space-y-6">

      {/* ---------------- TAB HEADER ---------------- */}
      <div className="flex gap-6 border-b border-white/10 pb-2">
        <button
          onClick={() => setActiveTab("upload")}
          className={`px-3 py-2 text-sm font-semibold ${
            activeTab === "upload"
              ? "text-indigo-500 border-b-2 border-indigo-500"
              : "text-gray-400"
          }`}
        >
          Upload Resources
        </button>

        <button
          onClick={() => setActiveTab("ai")}
          className={`px-3 py-2 text-sm font-semibold ${
            activeTab === "ai"
              ? "text-indigo-500 border-b-2 border-indigo-500"
              : "text-gray-400"
          }`}
        >
          AI Generated Content
        </button>
      </div>

      {/* ---------------- UPLOAD TAB ---------------- */}
      {activeTab === "upload" && (
        <div className="space-y-6">

          {/* Upload PDF / Images / Docs */}
          <UploadResourceForm
            chapterId={chapterId}
            onUploadedAction={refreshAction}
          />

          {/* 🎥 Add YouTube Videos */}
          <Button className="bg-indigo-600 text-white" onClick={onOpenYoutubeFinderAction}>
            🎥 Add YouTube Videos
          </Button>

          {/* Uploaded Resources List */}
          <ResourceListV2
            chapterId={chapterId}
            hierarchy={hierarchy}
            refreshFlag={refreshFlag}
            refreshAction={refreshAction}
            onAISendAction={onAISendAction}
          />
        </div>
      )}

      {/* ---------------- AI TAB ---------------- */}
      {activeTab === "ai" && (
        <AIOutputs chapterId={chapterId} />
      )}
    </div>
  );
}
