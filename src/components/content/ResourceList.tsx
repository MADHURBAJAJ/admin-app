"use client";

import { useState, useCallback } from "react";
import { toast } from "sonner";
import type { HierarchyObject } from "@/types/hierarchy";

// ✅ CORRECT import
import ResourceListV2 from "@/modules/chapter-resources/components/ResourceListV2";

type ResourceListProps = {
  chapterId: string;
  hierarchy: HierarchyObject | null;
  onAISendAction: (
    purpose: string,
    prompt: string,
    selectedResources: any[],
    chapterId: string
  ) => Promise<any>;
};

/**
 * ✅ ResourceList Wrapper
 * Acts as a bridge between ContentPage and ResourceListV2.
 * Handles refresh toggling and AI-send forwarding.
 */
export default function ResourceList({
  chapterId,
  hierarchy,
  onAISendAction,
}: ResourceListProps) {
  // 🔁 Force refresh trigger
  const [refreshFlag, setRefreshFlag] = useState(false);

  // 🔄 Manual refresh exposed to child
  const fetchContents = useCallback(() => {
    console.log("🔄 Manual refresh triggered from ResourceList");
    setRefreshFlag((prev) => !prev);
  }, []);

  /**
   * 🤖 AI send wrapper
   * Simply forwards args to parent handler with safety
   */
  const handleAISendWrapper = async (
    purpose: string,
    prompt: string,
    selectedResources: any[],
    chapterId: string
  ) => {
    try {
      const result = await onAISendAction(
        purpose,
        prompt,
        selectedResources,
        chapterId
      );
      console.log("📩 [ResourceList] AI response:", result);
      return result;
    } catch (err) {
      console.error("❌ [ResourceList] AI send failed:", err);
      toast.error("❌ Failed to process AI request.");
      return null;
    }
  };

  return (
    <div className="mt-4">
      <ResourceListV2
        chapterId={chapterId}
        hierarchy={hierarchy}
        refreshFlag={refreshFlag}
        refreshAction={fetchContents}
        onAISendAction={handleAISendWrapper}
      />
    </div>
  );
}
