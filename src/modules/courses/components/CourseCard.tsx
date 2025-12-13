// src/modules/courses/components/CourseCard.tsx

"use client";

import React, { useState, useRef, useEffect } from "react";
import type { CourseItem } from "../types";

type Props = {
  item: CourseItem;
  selected: boolean;
  onClick: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
};

const CourseCard: React.FC<Props> = ({
  item,
  selected,
  onClick,
  onEdit,
  onDelete,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Close menu on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  return (
    <div
      className={`w-full border rounded-lg px-4 py-3 mb-2 flex items-center justify-between transition
        ${selected ? "border-blue-600 bg-blue-50" : "border-gray-300 bg-white hover:bg-gray-50"}
      `}
    >
      <button
        type="button"
        className="flex-1 text-left"
        onClick={onClick}
      >
        <span className="font-medium">{item.name}</span>
      </button>

      {(onEdit || onDelete) && (
        <div className="relative ml-2" ref={menuRef}>
          <button
            type="button"
            className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <span className="text-xl leading-none">⋮</span>
          </button>

          {menuOpen && (
            <div className="absolute right-0 mt-1 w-28 bg-white border rounded shadow text-sm z-10">
              {onEdit && (
                <button
                  type="button"
                  className="w-full text-left px-3 py-1.5 hover:bg-gray-100"
                  onClick={() => {
                    setMenuOpen(false);
                    onEdit();
                  }}
                >
                  Edit
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  className="w-full text-left px-3 py-1.5 text-red-600 hover:bg-red-50"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete();
                  }}
                >
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CourseCard;
