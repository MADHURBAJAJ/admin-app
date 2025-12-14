"use client";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";

type SimpleItem = { id: string; name: string };

type HeatmapTabProps = {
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

export default function HeatmapTab(props: HeatmapTabProps) {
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
  } = props;

  return (
    <div className="mt-6 space-y-6">
      <div className="grid grid-cols-5 gap-4">
        {/* COURSE */}
        <div>
          <Label>Course</Label>
          <Select
            value={courseId}
            onValueChange={onCourseChange}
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
            onValueChange={onLevelChange}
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
            onValueChange={onGroupChange}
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
            onValueChange={onPaperChange}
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

      <div className="border rounded-lg p-4 text-sm text-gray-500">
        <p className="font-medium mb-2">Exam Heatmap (placeholder)</p>
        <p>
          Later: show chapter / concept on Y-axis, attempts / years on X-axis,
          and frequency/intensity as colors. This will read from your mapping +
          questions tables.
        </p>
      </div>
    </div>
  );
}
