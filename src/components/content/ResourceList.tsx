"use client";

import { useState, useCallback } from "react";
import { toast } from "sonner";
import ResourceListV2 from "@/components/content/ResourceListV2";
import type { HierarchyObject } from "@/types/hierarchy";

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
 * Acts as a bridge between the ContentPage and ResourceListV2.
 * Handles refresh flag toggling and provides an AI-send handler.
 */
export default function ResourceList({
  chapterId,
  hierarchy,
  onAISendAction, // parent’s handler
}: ResourceListProps) {
  // Force refresh trigger — toggled when uploads or deletes happen
  const [refreshFlag, setRefreshFlag] = useState(false);

  // Manual refresh option for child
  const fetchContents = useCallback(() => {
    console.log("🔄 Manual refresh triggered from parent.");
    setRefreshFlag((prev) => !prev);
  }, []);

  /**
   * 🔥 FIXED WRAPPER:
   * Now accepts 3 arguments and forwards all 3 to ContentPage.
   */
  const handleAISendWrapper = async (
  purpose: string,
  prompt: string,
  selectedResources: any[],
  chapterId: string
) => {
  try {
    const out = await onAISendAction(purpose, prompt, selectedResources, chapterId);
    console.log("📩 [ResourceList Wrapper] Parent returned:", out);
    return out;
  } catch (err) {
    console.error("❌ [ResourceList Wrapper] Error:", err);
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
        onAISendAction={(purpose, prompt, selectedResources, chapterId) =>
  handleAISendWrapper(purpose, prompt, selectedResources, chapterId)
}

      />
    </div>
  );
}
