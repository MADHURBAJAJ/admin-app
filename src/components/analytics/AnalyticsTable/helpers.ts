import type { AnalyticsJson } from "../examAnalyticsTypes";

// Build a nested tree structure from flat chapter_tree rows
// Expected minimal shape per row: { id, parent_id, node_type, title, chapter_id, ... }
// Build a nested tree from flat chapter_tree rows returned by Supabase.
// Expected row shape (at minimum): { id, parent_id, node_type, title?, chapter_name?, topic_name?, concept_name? }
export function buildChapterTreeFromRows(rows: any[]): any[] {
	if (!Array.isArray(rows) || rows.length === 0) return [];

	// Normalize into a map by id and ensure each node has a children array.
	const byId: Record<string, any> = {};
	const roots: any[] = [];

	rows.forEach((row) => {
		if (!row || !row.id) return;
		byId[row.id] = {
			...row,
			title:
				row.title ||
				row.node_name ||
				row.name ||
				row.chapter_name ||
				row.topic_name ||
				row.concept_name ||
				row.label ||
				row.node_title ||
				null,
			children: [],
		};
	});

	// Link children to parents using parent_id; anything without a valid parent becomes a root.
	rows.forEach((row) => {
		if (!row || !row.id) return;
		const node = byId[row.id];
		if (!node) return;

		const parentId = row.parent_id;
		if (parentId && byId[parentId]) {
			byId[parentId].children.push(node);
		} else {
			roots.push(node);
		}
	});

	// Optional: sort children by node_type/title for a stable display.
	function sortTree(nodes: any[]) {
		nodes.sort((a, b) => {
			const at = String(a.node_type || "");
			const bt = String(b.node_type || "");
			if (at === bt) {
				return String(a.title || "").localeCompare(String(b.title || ""));
			}
			return at.localeCompare(bt);
		});
		nodes.forEach((n) => {
			if (Array.isArray(n.children) && n.children.length > 0) {
				sortTree(n.children);
			}
		});
	}

	sortTree(roots);
	return roots;
}

export function groupChaptersByName(chapters: AnalyticsJson[]): AnalyticsJson[] {
	return chapters;
}

export function getChapterYearSummary(_chapters: AnalyticsJson[]): any {
	return {};
}

export function getTopicYearSummary(_chapters: AnalyticsJson[]): any {
	return {};
}

export function normalizeAttemptKey(key: string): string {
	return key.trim().toLowerCase();
}

export function normalizeChapterName(name: string): string {
	return name.trim().toLowerCase();
}

