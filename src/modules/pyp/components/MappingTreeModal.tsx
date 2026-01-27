"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import MappingTreeLoader from "./MappingTreeLoader";
// Removed Dialog imports; will use a custom side panel

// Dynamically import TreeEditor for client-side rendering
const TreeEditor = dynamic(() => import("@/modules/chapter-tree/components/TreeEditor"), { ssr: false });

export default function MappingTreeModal({
  open,
  onCloseAction,
  chapterId,
  chapterName,
  onSelectConceptAction
}: {
  open: boolean;
  onCloseAction: () => void;
  chapterId: string;
  chapterName?: string;
  onSelectConceptAction?: (conceptNode: any, subtopicNode: any, topicNode: any) => void;
}) {
  // TODO: Replace TreeEditor with a mapping-focused tree component
  // For now, use TreeEditor as a placeholder
  if (!open) return null;
  return (
    <div className="flex flex-col h-full w-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-gray-50">
        <span className="font-semibold text-lg">Map to Chapter Tree</span>
        <button
          className="text-gray-500 hover:text-gray-800 text-xl font-bold px-2"
          onClick={onCloseAction}
          aria-label="Close"
        >
          ×
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-4">
          <MappingTreeLoader chapterId={chapterId} onSelectAction={onSelectConceptAction || (() => {})} />
      </div>
    </div>
  );
}
