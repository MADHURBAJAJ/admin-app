// src/app/(dashboard)/chapters/page.tsx
import { Suspense } from "react";
import ChaptersPageClient from "@/modules/chapters/list/components/ChaptersPageClient";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default function ChapterListPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading chapters...</div>}>
      <ChaptersPageClient />
    </Suspense>
  );
}
