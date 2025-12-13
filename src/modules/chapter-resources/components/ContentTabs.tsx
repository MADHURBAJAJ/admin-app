"use client";

import { useEffect, useState } from "react";
import UploadResourceForm from "@/modules/chapter-resources/components/UploadResourceForm";
import ResourceListV2 from "@/modules/chapter-resources/components/ResourceListV2";
import AIOutputs from "@/modules/chapter-resources/components/AIOutputs";
import SendToAIModal from "@/modules/chapter-resources/components/SendToAIModal";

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

  // AI modal for regenerate (uses same SendToAIModal)
  const [aiModalOpen, setAIModalOpen] = useState(false);
  const [aiSelectedResources, setAISelectedResources] = useState<any[]>([]);
  const [aiPurpose, setAIPurpose] = useState<string>("");
  const [aiChapterId, setAIChapterId] = useState<string>("");

  /* Listen for regenerate events from AIOutputs */
  useEffect(() => {
    const handler = (e: Event) => {
      const ce = e as CustomEvent;
      const { purpose, sourceResources, chapterId: fromEvent } = ce.detail || {};

      console.log("📥 ContentTabs got regenerateAIOutput:", ce.detail);

      setAIPurpose(purpose || "");
      setAISelectedResources(sourceResources || []);
      setAIChapterId(fromEvent || chapterId);

      setAIModalOpen(true);
    };

    window.addEventListener("regenerateAIOutput", handler);
    return () => window.removeEventListener("regenerateAIOutput", handler);
  }, [chapterId]);

  return (
    <div className="space-y-6">
      {/* TAB HEADER */}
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

      {/* UPLOAD TAB */}
      {activeTab === "upload" && (
        <div className="space-y-6">
          <UploadResourceForm
            chapterId={chapterId}
            onUploadedAction={refreshAction}
          />

          <Button
            className="bg-indigo-600 text-white"
            onClick={onOpenYoutubeFinderAction}
          >
            🎥 Add YouTube Videos
          </Button>

          <ResourceListV2
            chapterId={chapterId}
            hierarchy={hierarchy}
            refreshFlag={refreshFlag}
            refreshAction={refreshAction}
            onAISendAction={onAISendAction}
          />
        </div>
      )}

      {/* AI TAB */}
      {activeTab === "ai" && <AIOutputs chapterId={chapterId} />}

      {/* GLOBAL SEND-TO-AI MODAL FOR REGENERATE */}
      <SendToAIModal
        open={aiModalOpen}
        onCloseAction={() => setAIModalOpen(false)}
        selectedResources={aiSelectedResources}
        hierarchyContext={hierarchy}
        onAISendAction={onAISendAction}
        initialPurpose={aiPurpose}
        chapterIdOverride={aiChapterId}
      />
    </div>
  );
}
