import { Suspense } from "react";
import YoutubeFinderClient from "@/modules/youtube-content/components/YoutubeFinderClient";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export default function YoutubeFinderPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center">Loading YouTube Finder…</div>}>
      <YoutubeFinderClient />
    </Suspense>
  );
}
