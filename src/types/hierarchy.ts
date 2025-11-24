export type HierarchyObject = {
  chapter: { id: string; name: string } | null;
  subject: { id: string; name: string } | null;
  paper: { id: string; name: string } | null;
  group: { id: string; name: string } | null;
  level: { id: string; name: string; course_id: string } | null;
  course: { id: string; name: string } | null;
};
