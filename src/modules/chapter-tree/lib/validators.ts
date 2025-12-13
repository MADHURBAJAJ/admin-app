import type { FlatDbNode as FlatNode } from "../types";

export function validateTree(nodes: FlatNode[]) {
  if (!nodes.length) return { ok: false, error: "Tree is empty" };

  const topics = nodes.filter((n) => n.node_type === "topic");
  const concepts = nodes.filter((n) => n.node_type === "concept");

  if (!topics.length)
    return { ok: false, error: "No TOPIC nodes found" };

  if (!concepts.length)
    return { ok: false, error: "No CONCEPT nodes found" };

  return { ok: true };
}
