"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

import { Loader2, Trash2 } from "lucide-react";

type SimpleItem = { id: string; name: string };

type PapersTabProps = {
  courses: SimpleItem[];
  levels: SimpleItem[];
  groups: SimpleItem[];
  papers: SimpleItem[];
  subjects: SimpleItem[];

  courseId: string;
  levelId: string;
  groupId: string;
  paperId: string;
  subjectId: string;

  onCourseChangeAction: (id: string) => void;
  onLevelChangeAction: (id: string) => void;
  onGroupChangeAction: (id: string) => void;
  onPaperChangeAction: (id: string) => void;
  onSubjectChangeAction: (id: string) => void;

  onSelectPaperAction: (id: string) => void; // SPLIT ACTION
  onMapPaperAction: (id: string) => void;    // MAP ACTION (NEW)
};

export default function PapersTab(props: PapersTabProps) {
  const {
    courses,
    levels,
    groups,
    papers,
    subjects,
    courseId,
    levelId,
    groupId,
    paperId,
    subjectId,
    onCourseChangeAction,
    onLevelChangeAction,
    onGroupChangeAction,
    onPaperChangeAction,
    onSubjectChangeAction,
    onSelectPaperAction,
    onMapPaperAction,
  } = props;

  const [uploadedPapers, setUploadedPapers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadPapers = async () => {
    setLoading(true);

    try {
      const params = new URLSearchParams();
      params.set("course_id", courseId);
      if (levelId) params.set("level_id", levelId);
      if (groupId) params.set("group_id", groupId);
      if (paperId) params.set("paper_id", paperId);
      if (subjectId) params.set("subject_id", subjectId);

      const res = await fetch(`/api/pyp/list?${params.toString()}`);
      const json = await res.json();

      if (!json.success) throw new Error(json.error);

      setUploadedPapers(json.data || []);
    } catch (err: any) {
      alert("Failed to load question papers: " + err.message);
    }

    setLoading(false);
  };

  const deletePaper = async (id: string) => {
    if (!id) return;
    const ok = window.confirm("Delete this PDF and its data? Type DELETE_PYP in the next prompt to confirm.");
    if (!ok) return;
    const confirmStr = window.prompt("Type DELETE_PYP to confirm full deletion (PDF + AI outputs + record)");
    if (confirmStr !== "DELETE_PYP") return;
    setDeletingId(id);
    try {
      const res = await fetch("/api/pyp/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, delete_pdf: true, confirm: "DELETE_PYP" }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || "Delete failed");
      // Remove locally and then refresh server list
      setUploadedPapers((prev) => (Array.isArray(prev) ? prev.filter((p) => p.id !== id) : prev));
      await loadPapers();
      alert("Deleted PDF and associated data.");
    } catch (err: any) {
      console.error(err);
      alert("Failed to delete: " + err.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="mt-6 space-y-4">
      {/* FILTER BAR */}
      <div className="grid grid-cols-5 gap-4">
        <SelectField
          label="Course"
          value={courseId}
          onChange={onCourseChangeAction}
          items={courses}
        />

        <SelectField
          label="Level"
          value={levelId}
          onChange={onLevelChangeAction}
          items={levels}
          disabled={levels.length === 0}
        />

        <SelectField
          label="Group"
          value={groupId}
          onChange={onGroupChangeAction}
          items={groups}
          disabled={groups.length === 0}
        />

        <SelectField
          label="Paper"
          value={paperId}
          onChange={onPaperChangeAction}
          items={papers}
          disabled={papers.length === 0}
        />

        <SelectField
          label="Subject"
          value={subjectId}
          onChange={onSubjectChangeAction}
          items={subjects}
          disabled={subjects.length === 0}
        />
      </div>

      {/* LOAD BUTTON */}
      <div className="flex items-center justify-between">
        <Button size="sm" onClick={loadPapers} disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Load Papers
        </Button>

        <p className="text-xs text-gray-500">
          {uploadedPapers.length > 0
            ? `Showing ${uploadedPapers.length} paper(s)`
            : "No papers loaded yet"}
        </p>
      </div>

      {/* LIST OF PAPERS */}
      <div className="border rounded-lg divide-y">
        {uploadedPapers.length === 0 ? (
          <p className="text-gray-500 text-sm p-4">No papers found.</p>
        ) : (
          uploadedPapers.map((p) => {
            return (
              <div
                key={p.id}
                className="p-4 flex justify-between items-center hover:bg-gray-50 transition"
              >
                {/* LEFT SIDE */}
                <div
                  className="cursor-pointer"
                  onClick={() => onSelectPaperAction(p.id)}
                >
                  <p className="font-medium text-base">
                    {p.exam_month}/{p.exam_year}
                  </p>
                  <p className="text-xs text-gray-500">
                    {p.exam_type?.toUpperCase()} • {p.exam_month}/{p.exam_year}
                  </p>
                </div>

                {/* RIGHT SIDE — SPLIT + MAP */}
                <div className="flex gap-2">
                  {/* SPLIT BUTTON */}
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onSelectPaperAction(p.id)}
                  >
                    Split
                  </Button>

                  {/* MAP BUTTON */}
                  <Button
                    size="sm"
                    onClick={() => onMapPaperAction(p.id)}
                  >
                    Map
                  </Button>

                  {/* DELETE PDF BUTTON */}
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => deletePaper(p.id)}
                    disabled={deletingId === p.id}
                  >
                    {deletingId === p.id ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Deleting...
                      </>
                    ) : (
                      <>
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete
                      </>
                    )}
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  items,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (id: string) => void;
  items: SimpleItem[];
  disabled?: boolean;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Select disabled={disabled} value={value} onValueChange={onChange}>
        <SelectTrigger className="h-9 text-sm">
          <SelectValue placeholder={label} />
        </SelectTrigger>
        <SelectContent className="max-h-48">
          {items.map((x) => (
            <SelectItem key={x.id} value={x.id}>
              {x.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
