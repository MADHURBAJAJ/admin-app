// src/modules/courses/components/AddNewModal.tsx

"use client";

import React, { useEffect, useState } from "react";
import type { CourseLevel, LevelFlags } from "../types";

type SavePayload = {
  name: string;
  flags?: LevelFlags; // only for level
};

type Props = {
  open: boolean;
  level: CourseLevel | null;
  title: string;
  onClose: () => void;
  onSave: (payload: SavePayload) => Promise<void> | void;
};

const DEFAULT_FLAGS: LevelFlags = {
  has_groups: false,
  has_papers: false,
  has_subjects: false,
};

const AddNewModal: React.FC<Props> = ({ open, level, title, onClose, onSave }) => {
  const [name, setName] = useState("");
  const [flags, setFlags] = useState<LevelFlags>(DEFAULT_FLAGS);

  const isLevel = level === "level";
  const isPaper = level === "paper";

  // Validation rule: Level must have either papers or subjects
  const levelNeedsPaperOrSubject =
    isLevel && !flags.has_papers && !flags.has_subjects;

  useEffect(() => {
    if (open) {
      setName("");
      setFlags(DEFAULT_FLAGS);
    }
  }, [open]);

  if (!open || !level) return null;

  async function handleSave() {
    if (!name.trim()) return;

    // Safety check for Level rule
    if (levelNeedsPaperOrSubject) return;

    const payload: SavePayload = { name: name.trim() };

    if (isLevel) {
      payload.flags = flags;
    }

    await onSave(payload);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-sm p-4">
        <h2 className="text-lg font-semibold mb-3">{title}</h2>

        <label className="block text-sm font-medium mb-1">
          {isPaper
            ? "Paper (e.g. 'Paper 1 – Advanced Accounting')"
            : "Name"}
        </label>

        <input
          className="w-full border rounded px-3 py-2 mb-4 text-sm"
          placeholder={isPaper ? "Paper 1 – Advanced Accounting" : "Enter name"}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        {isLevel && (
          <div className="mb-4 space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={flags.has_groups}
                onChange={(e) =>
                  setFlags((prev) => ({
                    ...prev,
                    has_groups: e.target.checked,
                  }))
                }
              />
              Has Groups
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={flags.has_papers}
                onChange={(e) =>
                  setFlags((prev) => ({
                    ...prev,
                    has_papers: e.target.checked,
                  }))
                }
              />
              Has Papers
            </label>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={flags.has_subjects}
                onChange={(e) =>
                  setFlags((prev) => ({
                    ...prev,
                    has_subjects: e.target.checked,
                  }))
                }
              />
              Has Subjects
            </label>
          </div>
        )}

        {/* Validation message */}
        {levelNeedsPaperOrSubject && (
          <div className="mb-3 text-xs text-red-600">
            Please select at least <strong>Has Papers</strong> or{" "}
            <strong>Has Subjects</strong>.  
            One of them is compulsory.
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="px-3 py-1 text-sm border rounded"
            onClick={onClose}
          >
            Cancel
          </button>

          <button
            type="button"
            className="px-3 py-1 text-sm bg-blue-600 text-white rounded disabled:opacity-50"
            onClick={handleSave}
            disabled={
              !name.trim() ||
              (isLevel && levelNeedsPaperOrSubject)
            }
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default AddNewModal;
