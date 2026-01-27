export interface AnalyticsQuestion {
	attempt: string;
	question_no: string | number;
	question_text: string;
	marks: number;
}

export interface AnalyticsConcept {
	concept_name: string;
	times_asked: number;
	questions: AnalyticsQuestion[];
}

export interface AnalyticsTopic {
	topic_no: number;
	topic_name: string;
	subtopics?: { subtopic_name: string; concepts: AnalyticsConcept[] }[];
	concepts: AnalyticsConcept[];
}

export interface AnalyticsJson {
	chapter_no: number;
	chapter_name: string;
	node_id?: string | null;
	topics: AnalyticsTopic[];
}

