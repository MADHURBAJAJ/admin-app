"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

// Types for mapping tree nodes
export type MappingTreeNode = {
  id: string;
  parent_id: string | null;
  node_type: "topic" | "subtopic" | "concept";
  title: string;
  children?: MappingTreeNode[];
};

type MappingTreeLoaderProps = {
  chapterId: string;
  // subtopicNode or topicNode may be null when tree is shallow
  onSelectAction: (
    conceptNode: MappingTreeNode,
    subtopicNode?: MappingTreeNode | null,
    topicNode?: MappingTreeNode | null
  ) => void;
  selectedConceptId?: string;
};

// Utility to build a nested tree from flat nodes
function buildTree(flat: MappingTreeNode[]): MappingTreeNode[] {
  const idMap: Record<string, MappingTreeNode> = {};
  flat.forEach((n) => (idMap[n.id] = { ...n, children: [] }));
  const roots: MappingTreeNode[] = [];
  flat.forEach((n) => {
    if (n.parent_id && idMap[n.parent_id]) {
      idMap[n.parent_id].children!.push(idMap[n.id]);
    } else {
      roots.push(idMap[n.id]);
    }
  });
  return roots;
}

export default function MappingTreeLoader({ chapterId, onSelectAction, selectedConceptId }: MappingTreeLoaderProps) {
  const [treeData, setTreeData] = useState<MappingTreeNode[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchTree() {
      setLoading(true);
      const { data, error } = await supabase
        .from("chapter_tree")
        .select("id, parent_id, node_type, title")
        .eq("chapter_id", chapterId)
        .order("node_path", { ascending: true });
      if (error) {
        setTreeData([]);
        setLoading(false);
        return;
      }
      setTreeData(buildTree(data || []));
      setLoading(false);
    }
    if (chapterId) fetchTree();
  }, [chapterId]);

  if (loading) return <div className="p-4 text-gray-500">Loading tree…</div>;
  if (!treeData.length) return <div className="p-4 text-gray-400">No tree data found.</div>;

  return (
    <div className="overflow-y-auto h-full">
      <MappingTree
        treeData={treeData}
        onSelectAction={onSelectAction}
        selectedConceptId={selectedConceptId}
      />
    </div>
  );
}

// Pure UI tree (checkbox only, no edit/delete/indent)
type MappingTreeProps = {
  treeData: MappingTreeNode[];
  onSelectAction: (
    conceptNode: MappingTreeNode,
    subtopicNode?: MappingTreeNode | null,
    topicNode?: MappingTreeNode | null
  ) => void;
  selectedConceptId?: string;
};

function MappingTree({ treeData, onSelectAction, selectedConceptId }: MappingTreeProps) {
  const [selectedId, setSelectedId] = useState<string | null>(selectedConceptId || null);

  // Helper to find parent nodes for a concept
  function findParents(node: MappingTreeNode, id: string, path: MappingTreeNode[] = []): MappingTreeNode[] | null {
    if (node.id === id) return [...path, node];
    if (!node.children) return null;
    for (const child of node.children) {
      const res = findParents(child, id, [...path, node]);
      if (res) return res;
    }
    return null;
  }

  function renderTree(nodes: MappingTreeNode[]) {
    return (
      <ul className="pl-4">
        {nodes.map((node) => (
          <li key={node.id} className="mb-1">
            <div className="flex items-center gap-2">
              {node.node_type === "concept" ? (
                <input
                  type="checkbox"
                  checked={selectedId === node.id}
                  onChange={() => {
                    setSelectedId(node.id);
                    // Find topic/subtopic parents
                    for (const chapter of treeData) {
                      const path = findParents(chapter, node.id);
                      if (path && path.length >= 3) {
                        const [topicNode, subtopicNode, conceptNode] = path;
                        onSelectAction(conceptNode, subtopicNode, topicNode);
                        break;
                      }
                      // Handle topic -> concept (no subtopic)
                      if (path && path.length === 2) {
                        const [topicNode, conceptNode] = path;
                        onSelectAction(conceptNode, null, topicNode);
                        break;
                      }
                      // Handle flat concept node
                      if (path && path.length === 1) {
                        const [conceptNode] = path;
                        onSelectAction(conceptNode, null, null);
                        break;
                      }
                    }
                  }}
                  className="accent-blue-600"
                />
              ) : null}
              <span className={`text-sm ${node.node_type === "concept" ? "font-medium" : "font-normal"}`}>{node.title}</span>
            </div>
            {node.children && node.children.length > 0 && renderTree(node.children)}
          </li>
        ))}
      </ul>
    );
  }

  return renderTree(treeData);
}
