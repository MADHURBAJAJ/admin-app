
import React, { useMemo } from "react";
import { AnalyticsJson } from "./AnalyticsTable";

type Props = {
	data: AnalyticsJson[];
};

export default function HeatmapPanel({ data }: Props) {
	const stats = useMemo(() => {
		const rows: Array<{ label: string; questions: number; marks: number }> = [];
		(data || []).forEach((chapter) => {
			let chapterCount = 0;
			let chapterMarks = 0;
			(chapter.topics || []).forEach((topic) => {
				const countMarks = (concepts: any[]) => {
					(concepts || []).forEach((concept) => {
						(concept.questions || []).forEach((q: any) => {
							chapterCount += 1;
							const m = typeof q.marks === "number" && !Number.isNaN(q.marks) ? q.marks : 0;
							chapterMarks += m;
						});
					});
				};
				if (Array.isArray(topic.subtopics) && topic.subtopics.length > 0) {
					topic.subtopics.forEach((sub: any) => countMarks(sub.concepts));
				} else {
					countMarks(topic.concepts);
				}
			});
			rows.push({ label: chapter.chapter_name, questions: chapterCount, marks: chapterMarks });
		});
		return rows.sort((a, b) => b.questions - a.questions);
	}, [data]);

	if (!stats.length) {
		return <div className="text-sm text-muted-foreground">No data to show.</div>;
	}

	const maxQ = Math.max(...stats.map((s) => s.questions)) || 1;

	return (
		<div className="space-y-2">
			{stats.map((row) => {
				const intensity = row.questions / maxQ;
				const bg =
					intensity === 0 ? "bg-gray-100" : intensity < 0.34 ? "bg-green-100" : intensity < 0.67 ? "bg-yellow-200" : "bg-red-200";
				return (
					<div key={row.label} className={`flex items-center justify-between rounded border px-3 py-2 ${bg}`}>
						<span className="font-medium">{row.label || "(unknown chapter)"}</span>
						<span className="text-xs text-muted-foreground">{row.questions} questions • {row.marks} marks</span>
					</div>
				);
			})}
		</div>
	);
}
