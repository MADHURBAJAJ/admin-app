"use client";
import { useEffect, useState } from "react";

// Types for tree nodes
type TreeNode = {
  id: string;
  name: string;
  children?: TreeNode[];
  type: "chapter" | "topic" | "subtopic" | "concept";
};

type MappingTreeProps = {
  treeData: TreeNode[];
  onSelectAction: (conceptNode: TreeNode, subtopicNode: TreeNode, topicNode: TreeNode) => void;
  selectedConceptId?: string;
};

export default function MappingTree({ treeData, onSelectAction, selectedConceptId }: MappingTreeProps) {
  // Track selected concept node id
  const [selectedId, setSelectedId] = useState<string | null>(selectedConceptId || null);

  // Helper to find parent nodes for a concept
  function findParents(node: TreeNode, id: string, path: TreeNode[] = []): TreeNode[] | null {
    if (node.id === id) return [...path, node];
    if (!node.children) return null;
    for (const child of node.children) {
      const res = findParents(child, id, [...path, node]);
      if (res) return res;
    }
    return null;
  }

  // Render tree recursively
  function renderTree(nodes: TreeNode[]) {
    return (
      <ul className="pl-4">
        {nodes.map((node) => (
          <li key={node.id} className="mb-1">
            <div className="flex items-center gap-2">
              {node.type === "concept" ? (
                <input
                  type="checkbox"
                  checked={selectedId === node.id}
                  onChange={() => {
                    setSelectedId(node.id);
                    // Find topic/subtopic parents
                    for (const chapter of treeData) {
                      const path = findParents(chapter, node.id);
                      if (path && path.length >= 4) {
                        const [chapterNode, topicNode, subtopicNode, conceptNode] = path;
                        onSelectAction(conceptNode, subtopicNode, topicNode);
                        break;
                      }
                    }
                  }}
                  className="accent-blue-600"
                />
              ) : null}
              <span className={`text-sm ${node.type === "concept" ? "font-medium" : "font-normal"}`}>{node.name}</span>
            </div>
            {node.children && node.children.length > 0 && renderTree(node.children)}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="overflow-y-auto h-full">
      {renderTree(treeData)}
    </div>
  );
}
