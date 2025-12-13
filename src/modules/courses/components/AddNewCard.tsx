// src/modules/courses/components/AddNewCard.tsx

"use client";

import React from "react";

type Props = {
  label: string;
  onClick: () => void;
};

const AddNewCard: React.FC<Props> = ({ label, onClick }) => {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full text-left border border-dashed rounded-lg px-4 py-3 mb-2
                 text-gray-600 hover:bg-gray-50 hover:border-gray-400"
    >
      + {label}
    </button>
  );
};

export default AddNewCard;
