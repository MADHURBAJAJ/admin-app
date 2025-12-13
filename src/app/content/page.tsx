import { Suspense } from "react";
import ContentPageClient from "@/modules/chapter-resources/components/ContentPageClient";


export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default function ContentPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center">Loading content…</div>}>
      <ContentPageClient />
    </Suspense>
  );
}
