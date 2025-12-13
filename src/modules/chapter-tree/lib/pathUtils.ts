/**
 * Compute the next root-level node path.
 */
export const computeRootPath = (nodes: { parent_id: string | null; node_path: string }[]) => {
  const roots = nodes.filter(n => n.parent_id === null);
  if (!roots.length) return "1";

  const max = Math.max(
    ...roots.map(r => Number(r.node_path.split(".").pop()))
  );
  return String(max + 1);
};

/**
 * Compute path for new child under a parent.
 */
export const computeChildPath = (parentPath: string, children: { node_path: string }[]) => {
  if (!children.length) return `${parentPath}.1`;

  const max = Math.max(
    ...children.map(c => Number(c.node_path.split(".").pop()))
  );
  return `${parentPath}.${max + 1}`;
};

/**
 * Update all descendant paths when node_path changes.
 */
export const updateNodePathRecursive = (
  nodes: any[],
  nodeId: string
) => {
  const node = nodes.find(n => n.id === nodeId);
  if (!node) return nodes;

  const children = nodes.filter(n => n.parent_id === nodeId);

  children.forEach((child, i) => {
    child.node_path = `${node.node_path}.${i + 1}`;
    updateNodePathRecursive(nodes, child.id);
  });

  return nodes;
};
