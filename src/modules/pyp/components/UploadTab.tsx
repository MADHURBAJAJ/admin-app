"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Loader2, UploadCloud } from "lucide-react";

type SimpleItem = { id: string; name: string };

type UploadTabProps = {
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
  onCourseChange: (id: string) => void;
  onLevelChange: (id: string) => void;
  onGroupChange: (id: string) => void;
  onPaperChange: (id: string) => void;
  onSubjectChange: (id: string) => void;
  validateHierarchy: () => boolean;
};

// ---------------- AUTO LABEL SUPPORT ---------------- //
const monthNames = [
  "",
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const generateAttemptLabel = (
  examType: string,
  examMonth: string,
  examYear: string
): string => {
  if (!examYear) return "";

  const m = examMonth ? monthNames[Number(examMonth)] : "";

  switch (examType) {
    case "MAIN":
      return m ? `${m} ${examYear}` : `${examYear}`;
    case "RTP":
      return m ? `RTP ${m} ${examYear}` : `RTP ${examYear}`;
    case "MTP":
      return m ? `MTP ${m} ${examYear}` : `MTP ${examYear}`;
    case "MOCK":
      return m ? `Mock ${m} ${examYear}` : `Mock ${examYear}`;
    default:
      return "";
  }
};

export default function UploadTab(props: UploadTabProps) {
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
    onCourseChange,
    onLevelChange,
    onGroupChange,
    onPaperChange,
    onSubjectChange,
    validateHierarchy,
  } = props;

  // MULTI-FILE SUPPORT
  const [files, setFiles] = useState<FileList | null>(null);

  const [examYear, setExamYear] = useState("");
  const [examMonth, setExamMonth] = useState("");
  const [examType, setExamType] = useState("MAIN");
  const [attemptLabel, setAttemptLabel] = useState("");

  const [manualOverride, setManualOverride] = useState(false);
  const [uploading, setUploading] = useState(false);

  // AUTO-GENERATED ATTEMPT LABEL
  useEffect(() => {
    if (manualOverride) return;
    setAttemptLabel(generateAttemptLabel(examType, examMonth, examYear));
  }, [examType, examMonth, examYear, manualOverride]);

  const handleUpload = async () => {
    if (!files || files.length === 0) {
      alert("Select one or more PDF files");
      return;
    }

    if (!examYear) {
      alert("Exam Year is required");
      return;
    }

    if (!validateHierarchy()) return;

    setUploading(true);

    try {
      const formData = new FormData();

      for (const f of Array.from(files)) {
        formData.append("file", f);
      }

      formData.append("course_id", courseId);
      if (levelId) formData.append("level_id", levelId);
      if (groupId) formData.append("group_id", groupId);
      if (paperId) formData.append("paper_id", paperId);
      if (subjectId) formData.append("subject_id", subjectId);

      formData.append("exam_year", examYear);
      formData.append("exam_month", examMonth);
      formData.append("exam_type", examType);
      formData.append("attempt_label", attemptLabel);

      const res = await fetch("/api/pyp/upload", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.error || "Upload failed");
      }

      alert("Uploaded successfully!");
      setFiles(null);
    } catch (e: any) {
      console.error(e);
      alert("Upload failed: " + e.message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mt-6 space-y-6">
      {/* HORIZONTAL DROPDOWN ROW */}
      <div className="grid grid-cols-5 gap-4">
        {/* COURSE */}
        <div>
          <Label>Course</Label>
          <Select
            value={courseId}
            onValueChange={(v) => {
              onCourseChange(v);
            }}
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue placeholder="Course" />
            </SelectTrigger>
            <SelectContent className="max-h-48 w-[200px] text-sm">
              {courses.map((x) => (
                <SelectItem key={x.id} value={x.id}>
                  {x.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* LEVEL */}
        <div>
          <Label>Level</Label>
          <Select
            disabled={levels.length === 0}
            value={levelId}
            onValueChange={(v) => {
              onLevelChange(v);
            }}
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue
                placeholder={levels.length === 0 ? "N/A" : "Level"}
              />
            </SelectTrigger>
            {levels.length > 0 && (
              <SelectContent className="max-h-48 w-[200px] text-sm">
                {levels.map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.name}
                  </SelectItem>
                ))}
              </SelectContent>
            )}
          </Select>
        </div>

        {/* GROUP */}
        <div>
          <Label>Group</Label>
          <Select
            disabled={groups.length === 0}
            value={groupId}
            onValueChange={(v) => {
              onGroupChange(v);
            }}
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue
                placeholder={groups.length === 0 ? "N/A" : "Group"}
              />
            </SelectTrigger>
            {groups.length > 0 && (
              <SelectContent className="max-h-48 w-[200px] text-sm">
                {groups.map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.name}
                  </SelectItem>
                ))}
              </SelectContent>
            )}
          </Select>
        </div>

        {/* PAPER */}
        <div>
          <Label>Paper</Label>
          <Select
            disabled={papers.length === 0}
            value={paperId}
            onValueChange={(v) => {
              onPaperChange(v);
            }}
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue
                placeholder={papers.length === 0 ? "N/A" : "Paper"}
              />
            </SelectTrigger>
            {papers.length > 0 && (
              <SelectContent className="max-h-48 w-[200px] text-sm">
                {papers.map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.name}
                  </SelectItem>
                ))}
              </SelectContent>
            )}
          </Select>
        </div>

        {/* SUBJECT */}
        <div>
          <Label>Subject</Label>
          <Select
            disabled={subjects.length === 0}
            value={subjectId}
            onValueChange={onSubjectChange}
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue
                placeholder={subjects.length === 0 ? "N/A" : "Subject"}
              />
            </SelectTrigger>
            {subjects.length > 0 && (
              <SelectContent className="max-h-48 w-[200px] text-sm">
                {subjects.map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {x.name}
                  </SelectItem>
                ))}
              </SelectContent>
            )}
          </Select>
        </div>
      </div>

      {/* FILE INPUT */}
      <div>
        <Label>Upload PDF(s)</Label>
        <Input
          type="file"
          multiple
          accept="application/pdf"
          onChange={(e) => setFiles(e.target.files)}
        />
        <p className="text-xs text-gray-500 mt-1">
          You can upload multiple papers at once.
        </p>
      </div>

      {/* EXAM INFO */}
      <div className="grid grid-cols-3 gap-4">
        <div>
          <Label>Year</Label>
          <Input
            value={examYear}
            onChange={(e) => {
              setExamYear(e.target.value);
              setManualOverride(false);
            }}
          />
        </div>

        <div>
          <Label>Month</Label>
          <Input
            value={examMonth}
            onChange={(e) => {
              setExamMonth(e.target.value);
              setManualOverride(false);
            }}
            placeholder="1-12"
          />
        </div>

        <div>
          <Label>Type</Label>
          <Select
            value={examType}
            onValueChange={(v) => {
              setExamType(v);
              setManualOverride(false);
            }}
          >
            <SelectTrigger className="h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="MAIN">MAIN</SelectItem>
              <SelectItem value="RTP">RTP</SelectItem>
              <SelectItem value="MTP">MTP</SelectItem>
              <SelectItem value="MOCK">MOCK</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* ATTEMPT LABEL */}
      <div>
        <Label>Attempt Label</Label>
        <Input
          value={attemptLabel}
          onChange={(e) => {
            setAttemptLabel(e.target.value);
            setManualOverride(true);
          }}
          placeholder="Auto-generated..."
        />
      </div>

      {/* UPLOAD BUTTON */}
      <Button onClick={handleUpload} disabled={uploading}>
        {uploading ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <UploadCloud className="mr-2 h-4 w-4" />
        )}
        Upload
      </Button>
    </div>
  );
}
