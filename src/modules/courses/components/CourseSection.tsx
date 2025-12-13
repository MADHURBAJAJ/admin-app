// src/modules/courses/components/CourseSection.tsx

"use client";

import React from "react";
import type { CourseItem } from "../types";
import CourseCard from "./CourseCard";
import AddNewCard from "./AddNewCard";

type Props = {
  title: string;
  items: CourseItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  addLabel: string;
  onAddNew: () => void;
  visible: boolean;
  onEditItem?: (id: string) => void;
  onDeleteItem?: (id: string) => void;
};

const CourseSection: React.FC<Props> = ({
  title,
  items,
  selectedId,
  onSelect,
  addLabel,
  onAddNew,
  visible,
  onEditItem,
  onDeleteItem,
}) => {
  if (!visible) return null;

  return (
    <section className="mb-6">
      <h2 className="text-base font-semibold mb-2">{title}</h2>
      <div>
        {items.map((item) => (
          <CourseCard
            key={item.id}
            item={item}
            selected={selectedId === item.id}
            onClick={() => onSelect(item.id)}
            onEdit={onEditItem ? () => onEditItem(item.id) : undefined}
            onDelete={onDeleteItem ? () => onDeleteItem(item.id) : undefined}
          />
        ))}
        <AddNewCard label={addLabel} onClick={onAddNew} />
      </div>
    </section>
  );
};

export default CourseSection;
