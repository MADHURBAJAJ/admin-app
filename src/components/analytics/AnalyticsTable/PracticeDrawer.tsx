"use client";

import React from "react";

export interface PracticeDrawerProps {
	openPractice: null | {
		scope: "chapter" | "topic" | "concept";
		title: string;
		filters: Record<string, unknown>;
		questions: Array<Record<string, unknown>>;
		loading: boolean;
	};
	onClose: () => void;
}

function PracticeDrawer({ openPractice, onClose }: PracticeDrawerProps) {
	if (!openPractice) return null;

	const { title, questions, loading, scope } = openPractice;

	return (
		<div className="fixed inset-0 z-40 flex justify-end bg-black/30">
			{/* Clickable backdrop */}
			<div className="flex-1" onClick={onClose} />
			{/* Drawer */}
			<div className="w-full max-w-md h-full bg-white shadow-xl flex flex-col border-l border-gray-200">
				<div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
					<div className="flex flex-col">
						<span className="text-sm font-semibold text-gray-900">{title}</span>
						<span className="text-xs text-gray-500 capitalize">Practice by {scope}</span>
					</div>
					<button
						type="button"
						className="text-xs px-2 py-1 rounded border border-gray-300 bg-white hover:bg-gray-100"
						onClick={onClose}
					>
						Close
					</button>
				</div>
				<div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
					{loading && (
						<div className="flex items-center justify-center py-8 text-sm text-gray-500">
							<span className="animate-spin mr-2 h-4 w-4 border-2 border-gray-400 border-t-transparent rounded-full" />
							Building practice set5
						</div>
					)}
					{!loading && (!questions || questions.length === 0) && (
						<div className="text-xs text-gray-500 py-4 text-center">
							No questions returned for this selection.
						</div>
					)}
					{!loading && questions && questions.length > 0 && (
						<div className="space-y-3">
							{questions.map((q, idx: number) => {
								const qAny = q as Record<string, unknown>;
								const number = qAny.question_no ?? qAny.number ?? idx + 1;
								const marks =
									typeof qAny.marks === "number" && !Number.isNaN(qAny.marks)
										? qAny.marks
										: undefined;
								const text = qAny.text || qAny.question || qAny.prompt || "(Missing question text)";
								const answer = qAny.answer;

								return (
								<div
									key={idx}
									className="border rounded-md p-3 bg-gray-50 flex flex-col gap-2 text-xs"
								>
									<div className="flex items-center gap-2 text-gray-700">
										<span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-mono">
											{number}
										</span>
										{qAny.attempt && (
											<span className="text-[10px] text-gray-500 ml-1">Attempt: {qAny.attempt}</span>
										)}
										{typeof marks === "number" && !Number.isNaN(marks) && (
											<span className="ml-auto text-[10px] text-gray-600 font-medium">{marks}m</span>
										)}
									</div>
									<div className="whitespace-pre-wrap text-[11px] text-gray-900">
										{text}
									</div>
									{typeof answer !== "undefined" && answer !== null && (
										<div className="mt-1 border-t border-dashed border-gray-300 pt-1 text-[11px] text-gray-700">
											<span className="font-semibold mr-1">Answer:</span>
											<span>{typeof answer === "string" ? answer : JSON.stringify(answer)}</span>
										</div>
									)}
								</div>
								);
							})}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}

export default PracticeDrawer;

