// src/modules/courses/components/DeleteConfirmModal.tsx

"use client";

import React from "react";

type Props = {
  open: boolean;
  title: string;
  message: string;
  onCancel: () => void;
  onConfirm: () => Promise<void> | void;
};

const DeleteConfirmModal: React.FC<Props> = ({
  open,
  title,
  message,
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;

  async function handleConfirm() {
    await onConfirm();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="bg-white rounded-lg shadow-lg w-full max-w-sm p-4">
        <h2 className="text-lg font-semibold mb-3 text-red-600">{title}</h2>
        <p className="text-sm mb-4">{message}</p>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="px-3 py-1 text-sm border rounded"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="px-3 py-1 text-sm bg-red-600 text-white rounded"
            onClick={handleConfirm}
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
};

export default DeleteConfirmModal;
