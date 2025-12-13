// src/modules/courses/components/EditModal.tsx

"use client";

import React, { useEffect, useState } from "react";

type Props = {
  open: boolean;
  title: string;
  initialName: string;
  onClose: () => void;
  onSave: (name: string) => Promise<void> | void;
};

const EditModal: React.FC<Props> = ({
  open,
  title,
  initialName,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initialName);

  useEffect(() => {
    if (open) {
      setName(initialName);
    }
  }, [open, initialName]);

  if (!open) return null;

  async function handleSave() {
    if (!name.trim()) return;
    await onSave(name.trim());
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-sm p-4">
        <h2 className="text-lg font-semibold mb-3">{title}</h2>

        <label className="block text-sm font-medium mb-1">Name</label>
        <input
          className="w-full border rounded px-3 py-2 mb-4 text-sm"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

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
            disabled={!name.trim()}
            onClick={handleSave}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export default EditModal;
