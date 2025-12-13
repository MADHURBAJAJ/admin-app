// src/app/(dashboard)/courses/page.tsx

"use client";

import CourseStructureManager from "@/modules/courses/components/CourseStructureManager";

export default function CoursesPage() {
  return (
    <div className="p-6">
      <CourseStructureManager />
    </div>
  );
}
