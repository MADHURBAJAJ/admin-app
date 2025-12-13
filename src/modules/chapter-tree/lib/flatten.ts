import crypto from "crypto";
import type { AssistantTreeNode, FlatDbNode } from "../types";

/**
 * Convert a nested Topic → Subtopic → Concept tree
 * into a flat list with node_path + parent_id.
 */
export function flattenAssistantTree(
  chapterId: string,
  nodes: AssistantTreeNode[]
): FlatDbNode[] {
  const flat: FlatDbNode[] = [];

  const walk = (
    list: AssistantTreeNode[],
    parentId: string | null,
    parentPath: string
  ) => {
    list.forEach((node, index) => {
      const nodeId = crypto.randomUUID();
      const childIndex = index + 1;
      const nodePath = parentId ? `${parentPath}.${childIndex}` : `${childIndex}`;

      const summary = node.short_summary ?? null;

      const explanationParts = [];
      if (node.definition) explanationParts.push(`Definition: ${node.definition}`);
      if (node.formula) explanationParts.push(`Formula: ${node.formula}`);
      if (node.example) explanationParts.push(`Example: ${node.example}`);

      const flatNode: FlatDbNode = {
        id: nodeId,
        chapter_id: chapterId,
        parent_id: parentId,
        node_type: node.type,
        title: node.title,
        summary: summary,
        short_explanation: summary,
        explanation: explanationParts.join("\n\n") || null,
        node_path: nodePath,
        order_index: childIndex,
      };

      flat.push(flatNode);

      if (node.children?.length) {
        walk(node.children, nodeId, nodePath);
      }
    });
  };

  walk(nodes, null, "");
  return flat;
}
