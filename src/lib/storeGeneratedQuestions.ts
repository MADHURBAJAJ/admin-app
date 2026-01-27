interface StoreGeneratedQuestionsPayload {
	subjectId: string | null;
	paperId: string | null;
	chapter_name: string | null;
	topic_name: string | null;
	concept_name: string | null;
	attempt: string | null;
	node_id: string;
	questions: string[];
}

interface StoreGeneratedQuestionsResult {
	ok: boolean;
	json: { success?: boolean; error?: string };
}

export async function storeGeneratedQuestionsApi(
	payload: StoreGeneratedQuestionsPayload,
): Promise<StoreGeneratedQuestionsResult> {
	try {
		const res = await fetch("/api/analytics/store-generated", {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(payload),
		});
		const json = await res.json();
		return { ok: res.ok, json };
	} catch (e: unknown) {
		const message = e instanceof Error ? e.message : "Unknown error";
		return { ok: false, json: { success: false, error: message } };
	}
}

