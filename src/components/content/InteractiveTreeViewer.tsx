"use client";

import { useState } from "react";
import { ChevronRight, ChevronDown, FolderTree } from "lucide-react";

export default function InteractiveTreeViewer({ tree }: { tree: any }) {
  console.log("🌳 Viewer received:", tree);

  if (!tree) {
    return <div className="text-gray-400 text-sm">No Tree Available</div>;
  }

  // 🔥 AUTO-MAP whatever structure AI saved
  const chapterName =
    tree.chapter ||
    tree.chapter_title ||
    "Chapter";

  const topics =
    tree.topics ||
    tree.tree ||     // your stored structure
    tree.children ||
    null;

  if (!topics) {
    return <div className="text-gray-400 text-sm">No Tree Available</div>;
  }

  return (
    <div className="space-y-2">
      <h2 className="text-lg font-semibold flex items-center gap-2">
        <FolderTree className="w-5 h-5 text-blue-400" />
        {chapterName}
      </h2>

      <div className="ml-2">
        {topics.map((topic: any, index: number) => (
          <TreeNode key={index} node={topic} level={0} />
        ))}
      </div>
    </div>
  );
}

function TreeNode({ node, level }: { node: any; level: number }) {
  const [open, setOpen] = useState(true);

  const hasChildren =
    (node.children && node.children.length > 0) ||
    (node.subtopics && node.subtopics.length > 0);

  const children = node.children || node.subtopics || [];

  return (
    <div className={`ml-${level === 0 ? "0" : "4"} my-1`}>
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
          {(node.id ? `${node.id}. ` : "")}
          {node.title || node.name}
        </span>
      </div>

      {hasChildren && open && (
        <div className="ml-5 border-l border-white/10 pl-3 mt-1">
          {children.map((child: any, idx: number) => (
            <TreeNode key={idx} node={child} level={level + 1} />
          ))}
        </div>
      )}
    </div>
  );
}
