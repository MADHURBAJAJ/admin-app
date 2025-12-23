"use client";

import { useState } from "react";

type Props = {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
};

export default function CollapsiblePanel({
  title,
  defaultOpen = true,
  children
}: Props) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border rounded mb-3 bg-white">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full text-left px-3 py-2 text-sm font-medium border-b bg-gray-50"
      >
        {open ? "▾" : "▸"} {title}
      </button>

      {open && <div className="p-3">{children}</div>}
    </div>
  );
}
