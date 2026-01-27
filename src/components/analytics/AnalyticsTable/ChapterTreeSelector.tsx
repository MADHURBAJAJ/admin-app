import React from "react";

function ChapterTreeSelector({
  chapterTree,
  onSelect,
  selectedNodeId,
}: {
  chapterTree: any[];
  onSelect: (node: any) => void;
  selectedNodeId?: string | null;
}) {
  const [expanded, setExpanded] = React.useState<{ [id: string]: boolean }>({});

  function renderNode(node: any): React.ReactNode {
    const isExpanded = !!expanded[node.id];
    const hasChildren = Array.isArray(node.children) && node.children.length > 0;

    return (
      <div style={{ marginLeft: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {hasChildren && (
            <button
              style={{
                border: "none",
                background: "none",
                cursor: "pointer",
                fontSize: 12,
              }}
              onClick={() =>
                setExpanded((e) => ({ ...e, [node.id]: !e[node.id] }))
              }
            >
              {isExpanded ? "▼" : "▶"}
            </button>
          )}
          <button
            style={{
              background: "#f0f4ff",
              border: "1px solid #bcd",
              borderRadius: 4,
              padding: "2px 8px",
              fontSize: 13,
              cursor: "pointer",
            }}
            onClick={() => {
              console.log('[ChapterTreeSelector] node clicked:', { id: node.id, title: node.title });
              onSelect(node);
            }}
            aria-pressed={selectedNodeId === node.id}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span
                style={{
                  padding: '2px 6px',
                  borderRadius: 4,
                  background: selectedNodeId === node.id ? '#dbeafe' : 'transparent',
                  border: selectedNodeId === node.id ? '1px solid #60a5fa' : 'none',
                }}
              >
                {node.title || node.chapter_name || node.topic_name || node.concept_name}
              </span>
              <span style={{ color: "#888", fontSize: 11 }}>
                ({node.node_type || "node"})
              </span>
            </span>
          </button>
        </div>
        {hasChildren && isExpanded && (
          <div>
            {node.children.map((child: any, index: number) => (
              <React.Fragment key={child.id || `${node.id}-child-${index}`}>
                {renderNode(child)}
              </React.Fragment>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      {Array.isArray(chapterTree) && chapterTree.length > 0 ? (
        chapterTree.map((node: any, index: number) => (
          <React.Fragment
            key={node.id || `root-${node.chapter_id || node.title || index}`}
          >
            {renderNode(node)}
          </React.Fragment>
        ))
      ) : (
        <div className="text-xs text-gray-500">No chapter tree data.</div>
      )}
    </div>
  );
}

export default ChapterTreeSelector;
