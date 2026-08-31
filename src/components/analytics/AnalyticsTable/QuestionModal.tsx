"use client";

import React from "react";

export interface QuestionModalProps {
	openQuestion: null | {
		question?: {
			question_no?: string | number;
			question_text?: string | null;
			full_question_text?: string | null;
			prompt?: string | null;
			attempt?: string | null;
			marks?: number | null;
		};
		concept?: { concept_name?: string | null };
		topic?: { topic_name?: string | null };
		chapter?: { chapter_name?: string | null };
	};
	onClose: () => void;
}

function QuestionModal(_props: QuestionModalProps) {
	const { openQuestion, onClose } = _props;

	React.useEffect(() => {
		if (!openQuestion) return;
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [openQuestion, onClose]);

	if (!openQuestion) return null;

	const { question, concept, topic, chapter } = openQuestion;
	const questionText =
		question?.question_text ||
		question?.full_question_text ||
		question?.prompt ||
		"Full question text is not available in this analytics record.";
	const marks = typeof question?.marks === "number" && !Number.isNaN(question.marks)
		? question.marks
		: 0;

	return (
		<div
			className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
			onMouseDown={(event) => {
				if (event.target === event.currentTarget) onClose();
			}}
		>
			<div
				role="dialog"
				aria-modal="true"
				aria-labelledby="analytics-question-title"
				className="relative w-full max-w-2xl rounded-lg bg-white p-5 shadow-xl"
			>
				<button
					type="button"
					aria-label="Close question"
					className="absolute right-3 top-2 text-2xl text-gray-500 hover:text-gray-900"
					onClick={onClose}
				>
					&times;
				</button>

				<h2 id="analytics-question-title" className="pr-8 text-base font-semibold text-gray-900">
					Question {question?.question_no || ""}
				</h2>
				<div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-600">
					<span>{question?.attempt || "Attempt unavailable"}</span>
					<span>{marks} mark{marks === 1 ? "" : "s"}</span>
				</div>

				<div className="mt-4 max-h-[55vh] overflow-y-auto whitespace-pre-wrap rounded-md border bg-gray-50 p-4 text-sm leading-6 text-gray-900">
					{questionText}
				</div>

				<div className="mt-4 space-y-1 text-xs text-gray-600">
					<div><span className="font-semibold">Chapter:</span> {chapter?.chapter_name || "—"}</div>
					<div><span className="font-semibold">Topic:</span> {topic?.topic_name || "—"}</div>
					<div><span className="font-semibold">Concept:</span> {concept?.concept_name || "—"}</div>
				</div>
			</div>
		</div>
	);
}

export default QuestionModal;
