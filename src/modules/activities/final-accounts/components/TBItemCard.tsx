"use client";

import { useDrag } from "react-dnd";
import { useRef } from "react";
import { useFinalAccountsStore } from "../state/useFinalAccountsStore";

type Props = {
  item: {
    key: string;
    label: string;
    amount: number;
    side: "Dr" | "Cr";
  };
};

export default function TBItemCard({ item }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const isPlaced = useFinalAccountsStore((s) => s.isPlaced(item.key));

  const [{ isDragging }, drag] = useDrag(() => ({
    type: "TB_ITEM",
    item,
    canDrag: !isPlaced,
    collect: (monitor) => ({
      isDragging: monitor.isDragging()
    })
  }));

  drag(ref);

  return (
    <div
      ref={ref}
      className={`
        grid grid-cols-[1fr_28px_64px]
        items-center
        px-2 py-1
        text-[11px]
        border rounded
        bg-white
        cursor-move
        ${isDragging ? "opacity-50" : ""}
        ${isPlaced ? "text-gray-400 cursor-not-allowed" : ""}
      `}
    >
      {/* Particular */}
      <span className="truncate">{item.label}</span>

      {/* Dr / Cr */}
      <span className="text-center font-medium">{item.side}</span>

      {/* Amount */}
      <span className="text-right">
        ₹{item.amount.toLocaleString()}
      </span>
    </div>
  );
}
