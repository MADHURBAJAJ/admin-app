"use client";

import React from "react";

export interface GeneratedViewerProps {
	openGenerated: null | {
		title: string;
		loading: boolean;
		questions: Array<Record<string, unknown>>;
	};
	onClose: () => void;
}

function GeneratedViewer({ openGenerated, onClose }: GeneratedViewerProps) {
	if (!openGenerated) return null;

	const { title, loading, questions } = openGenerated;

	return (
		<div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40">
			<div className="absolute inset-0" onClick={onClose} />
			<div className="relative z-10 w-full max-w-2xl max-h-[80vh] bg-white rounded-xl shadow-xl flex flex-col overflow-hidden mx-4">
				<div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
					<div className="flex flex-col">
						<span className="text-sm font-semibold text-gray-900">{title}</span>
						<span className="text-xs text-gray-500">Previously generated questions</span>
					</div>
					<button
						type="button"
						className="text-xs px-2 py-1 rounded border border-gray-300 bg-white hover:bg-gray-100"
						onClick={onClose}
					>
						Close
					</button>
				</div>
				<div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-xs">
					{loading && (
						<div className="flex items-center justify-center py-8 text-gray-500">
							<span className="animate-spin mr-2 h-4 w-4 border-2 border-gray-400 border-t-transparent rounded-full" />
							Loading generated questions…
						</div>
					)}
					{!loading && (!questions || questions.length === 0) && (
						<div className="py-6 text-center text-gray-500">
							No generated questions found for this node.
						</div>
					)}
					{!loading && questions && questions.length > 0 && (
						<div className="space-y-3">
							{questions.map((q, idx) => {
								const qAny = q as Record<string, unknown>;
								const number =
									qAny.question_number ?? qAny.question_no ?? qAny.number ?? idx + 1;
								const text = (qAny.text || qAny.question || qAny.prompt || "(Missing question text)") as string;
								const source = (qAny.source || qAny.node_name || qAny.concept_name || "") as string;
								const createdAt = (qAny.created_at || qAny.inserted_at || "") as string;
								return (
									<div
										key={idx}
										className="border rounded-md p-3 bg-gray-50 flex flex-col gap-2"
									>
										<div className="flex items-center gap-2 text-gray-700">
											<span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-mono">
												{number as React.ReactNode}
											</span>
											{source && (
												<span className="text-[10px] text-gray-500 ml-1">{source}</span>
											)}
											{createdAt && (
												<span className="ml-auto text-[10px] text-gray-400">
													{new Date(createdAt).toLocaleString?.() || createdAt}
												</span>
											)}
										</div>
										<div className="whitespace-pre-wrap text-[11px] text-gray-900">
											{text}
										</div>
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

export default GeneratedViewer;

