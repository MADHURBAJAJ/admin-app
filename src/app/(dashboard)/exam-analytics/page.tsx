import ExamAnalyticsTab from "@/components/analytics/ExamAnalyticsTab";
export default function ExamAnalyticsPage() {
  return (
    <div className="p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Analytics</h2>
        <a
          href="/exam-analytics/heatmap"
          className="text-xs px-3 py-1 rounded border bg-blue-50 text-blue-700 hover:bg-blue-100"
          title="Open Heat Map"
        >
          Heat Map
        </a>
      </div>
      <ExamAnalyticsTab />
    </div>
  );
}
