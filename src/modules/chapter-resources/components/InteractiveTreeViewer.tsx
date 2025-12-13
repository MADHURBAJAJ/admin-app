"use client";

import { useState } from "react";
import { ChevronRight, ChevronDown, FolderTree, Lightbulb } from "lucide-react";

export default function InteractiveTreeViewer({ tree }: { tree: any }) {
  if (!tree)
    return <div className="text-gray-400 text-sm">No Tree Available</div>;

  const chapterName = tree.chapter || tree.title || "Chapter";
  const children = tree.children || [];

  return (
    <div className="space-y-2">
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <FolderTree className="w-5 h-5 text-blue-400" />
        {chapterName}
      </h2>

      <div className="ml-2">
        {children.map((node: any, idx: number) => (
          <TreeNode key={idx} node={node} level={0} idx={idx} />
        ))}
      </div>
    </div>
  );
}

function TreeNode({ node, idx, level }: { node: any; idx: number; level: number }) {
  const [open, setOpen] = useState(true);

  const hasChildren = Array.isArray(node.children) && node.children.length > 0;

  return (
    <div className={`${level > 0 ? "ml-4" : ""} my-1`}>
      <div
        className="flex items-center gap-2 cursor-pointer select-none"
        onClick={() => hasChildren && setOpen(!open)}
      >
        {hasChildren ? (
          open ? (
            <ChevronDown className="w-4 h-4 text-blue-300" />
          ) : (
            <ChevronRight className="w-4 h-4 text-blue-300" />
          )
        ) : (
          <div className="w-4" />
        )}

        <span className="text-sm text-white">
          <span className="text-blue-300">{idx + 1}. </span>
          {node.title}
        </span>

        <span
          className={`ml-2 text-[10px] px-2 rounded-full ${
            node.type === "concept"
              ? "bg-green-700 text-green-200"
              : node.type === "subtopic"
              ? "bg-purple-700 text-purple-200"
              : "bg-blue-700 text-blue-200"
          }`}
        >
          {node.type}
        </span>
      </div>

      {node.type === "concept" && (
        <div className="ml-7 mt-1 text-gray-300 text-xs space-y-1 border-l border-white/10 pl-3">
          <div>
            <b>Summary:</b> {node.short_summary || "No summary yet"}
          </div>

          {node.icai_refs?.length > 0 && (
            <div>
              <b>ICAI Refs:</b>
              <ul className="list-disc ml-4">
                {node.icai_refs.map((ref: string, idx: number) => (
                  <li key={idx}>{ref}</li>
                ))}
              </ul>
            </div>
          )}

          <button className="mt-1 text-blue-400 hover:text-blue-200 flex items-center gap-1">
            <Lightbulb className="w-3 h-3" />
            View Concept Teaching Plan
          </button>
        </div>
      )}

      {hasChildren && open && (
        <div className="ml-5 border-l border-white/10 pl-3 mt-1">
          {node.children.map((child: any, childIdx: number) => (
            <TreeNode key={childIdx} node={child} idx={childIdx} level={level + 1} />
          ))}
        </div>
      )}
    </div>
  );
}
