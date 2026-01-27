"use client";

import React, { useState } from "react";

export interface ChatPracticePanelProps {
	scope: "chapter" | "topic" | "concept";
	title: string;
	nodeId: string | null;
	conceptNodeIds?: string[];
	onCloseAction: () => void;
}

function ChatPracticePanel({ scope, title, nodeId, conceptNodeIds, onCloseAction }: ChatPracticePanelProps) {
	const [input, setInput] = useState("");
	const [loading, setLoading] = useState(false);
	const [messages, setMessages] = useState<
		Array<{ id: string; role: "user" | "assistant"; content: string }>
	>([]);

	async function sendMessage(e: React.FormEvent) {
		e.preventDefault();
		const trimmed = input.trim();
		if (!trimmed) return;
		const id = `${Date.now()}`;
		setMessages((prev) => [...prev, { id, role: "user", content: trimmed }]);
		setInput("");
		setLoading(true);
		try {
			const res = await fetch("/api/analytics/practice-chat", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					scope,
					title,
					nodeId,
					conceptNodeIds,
					question: trimmed,
					messages: messages.map((m) => ({ role: m.role, content: m.content })),
				}),
			});
			const json = await res.json();
			const answer: string = json?.answer || json?.message || "(No answer returned)";
			setMessages((prev) => [
				...prev,
				{ id: `${id}-assistant`, role: "assistant", content: answer },
			]);
		} catch {
			setMessages((prev) => [
				...prev,
				{
					id: `${id}-error`,
					role: "assistant",
					content: "There was an error talking to the practice chat service.",
				},
			]);
		} finally {
			setLoading(false);
		}
	}

	return (
		<div className="fixed inset-0 z-40 flex flex-col bg-black/30">
			<div className="flex-1" onClick={onCloseAction} />
			<div className="w-full max-w-2xl mx-auto bg-white shadow-xl flex flex-col rounded-t-xl overflow-hidden">
				<div className="flex items-center justify-between px-4 py-3 border-b bg-gray-50">
					<div className="flex flex-col">
						<span className="text-sm font-semibold text-gray-900">{title}</span>
						<span className="text-xs text-gray-500 capitalize">
							Chat practice by {scope}
						</span>
					</div>
					<button
						type="button"
						className="text-xs px-2 py-1 rounded border border-gray-300 bg-white hover:bg-gray-100"
						onClick={onCloseAction}
					>
						Close
					</button>
				</div>
				<div className="flex-1 flex flex-col px-4 py-3 gap-3 max-h-[60vh]">
					<div className="flex-1 overflow-y-auto space-y-2 pr-1">
						{messages.length === 0 && (
							<div className="text-xs text-gray-500 text-center py-4">
								Ask a question about this {scope} to start chatting.
							</div>
						)}
						{messages.map((m) => (
							<div
								key={m.id}
								className={`flex ${
									m.role === "user" ? "justify-end" : "justify-start"
								}`}
							>
								<div
									className={`px-3 py-2 rounded-2xl text-[11px] max-w-[80%] whitespace-pre-wrap ${
										m.role === "user"
											? "bg-blue-600 text-white rounded-br-sm"
											: "bg-gray-100 text-gray-900 rounded-bl-sm"
									}`}
								>
									{m.content}
								</div>
							</div>
						))}
						{loading && (
							<div className="flex justify-start">
								<div className="px-3 py-2 rounded-2xl bg-gray-100 text-[11px] text-gray-500">
									Thinking...
								</div>
							</div>
						)}
					</div>
					<form onSubmit={sendMessage} className="mt-2 flex items-center gap-2 border-t pt-2">
						<input
							type="text"
							value={input}
							onChange={(e) => setInput(e.target.value)}
							placeholder="Ask a question about this chapter/topic/concept..."
							className="flex-1 text-xs px-3 py-2 border rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
						/>
						<button
							type="submit"
							disabled={loading || !input.trim()}
							className="text-xs px-3 py-2 rounded-md bg-blue-600 text-white disabled:opacity-50 disabled:cursor-not-allowed"
						>
							Send
						</button>
					</form>
				</div>
			</div>
		</div>
	);
}

export default ChatPracticePanel;

