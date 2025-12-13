// src/modules/courses/components/CourseBreadcrumb.tsx

"use client";

import React from "react";
import type { BreadcrumbSegment } from "../lib/hierarchyUtils";

type Props = {
  segments: BreadcrumbSegment[];
  onClickSegment: (level: BreadcrumbSegment["level"]) => void;
};

const CourseBreadcrumb: React.FC<Props> = ({ segments, onClickSegment }) => {
  if (!segments.length) return null;

  return (
    <div className="mb-4 text-sm text-gray-700">
      <span className="font-medium mr-2">Selected:</span>
      {segments.map((seg, idx) => (
        <span key={seg.level}>
          <button
            type="button"
            className="underline hover:text-blue-600"
            onClick={() => onClickSegment(seg.level)}
          >
            {seg.label}
          </button>
          {idx < segments.length - 1 && <span className="mx-1">→</span>}
        </span>
      ))}
    </div>
  );
};

export default CourseBreadcrumb;
