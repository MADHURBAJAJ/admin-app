"use client";

import React from "react";

export interface ChapterTreePanelProps {
  chapterTree: any[];
  selectedChapterTreeNodes: any[];
  panelSelectedNodeId: string | null;
  setPanelSelectedNodeId: React.Dispatch<React.SetStateAction<string | null>>;
  setOpenGenerator: React.Dispatch<React.SetStateAction<any>>;
  runConceptGenerationWithNodeId: (nodeId: string) => Promise<void>;
  panelRef: React.RefObject<HTMLDivElement>;
}

function ChapterTreePanel(_props: ChapterTreePanelProps) {
  return null;
}

export default ChapterTreePanel;

