"use client";

import { useDrop } from "react-dnd";
import { useRef, useState, useEffect } from "react";
import { useFinalAccountsStore } from "../state/useFinalAccountsStore";
import { checkPlacement } from "../rules/checkPlacement";
import { getAccountItems, type AccountItem } from "../selectors/getAccountItems";
import { calculateTotals } from "../selectors/calculateTotals";
import { splitBySide } from "../selectors/splitBySide";

type Props = {
  activeAdjustmentKey: string | null;
};

export default function TradingAccount({ activeAdjustmentKey }: Props) {

  const ref = useRef<HTMLDivElement>(null);

  /* ---------------- LOCAL UI STATE ---------------- */
  const [error, setError] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<any | null>(null);

  /* ---------------- STORE ---------------- */
  const placeItem = useFinalAccountsStore((s) => s.placeItem);
  const placements = useFinalAccountsStore((s) => s.placements);
  const appliedAdjustments = useFinalAccountsStore(
    (s) => s.appliedAdjustments
  );

  /* ---------------- BASE ITEMS ---------------- */
  const baseItems = getAccountItems(
    "Trading",
    placements,
    appliedAdjustments
  );

  /* ---------------- PREVIEW MERGE (TYPE-SAFE) ---------------- */
  const items: AccountItem[] = previewItem
    ? [
        ...baseItems,
        {
          key: "__preview__",
          label: previewItem.label,
          amount: previewItem.amount,
          source: "TB" // valid domain value, UI-only usage
        }
      ]
    : baseItems;

  const { debit, credit } = splitBySide(items);
  const totals = calculateTotals(items);

  /* ---------------- DND ---------------- */
  const [{ isOver, canDrop }, drop] = useDrop(() => ({
    accept: "TB_ITEM",

    canDrop: (item: any) => {
      if (placements[item.key]) return false;
      return checkPlacement(item.key, "Trading").allowed;
    },

    hover: (item: any) => {
      if (placements[item.key]) {
        setPreviewItem(null);
        setError(null);
        return;
      }

      const result = checkPlacement(item.key, "Trading");

      if (!result.allowed) {
        setPreviewItem(null);
        setError(result.reason ?? null);
        return;
      }

      setError(null);
      setPreviewItem(item); // 👻 ghost preview
    },

    drop: (item: any) => {
      setPreviewItem(null);
      setError(null);

      if (placements[item.key]) return;

      const result = checkPlacement(item.key, "Trading");
      if (!result.allowed) return;

      placeItem(item.key, "Trading");
    },

    collect: (monitor) => ({
      isOver: monitor.isOver({ shallow: true }),
      canDrop: monitor.canDrop()
    })
  }));

  /* ---------------- CLEAR ON LEAVE ---------------- */
  useEffect(() => {
    if (!isOver) {
      setPreviewItem(null);
      setError(null);
    }
  }, [isOver]);

  drop(ref);

  const isOverlayActive = Boolean(activeAdjustmentKey);

const rowClass = (item: AccountItem) => {
  // Ignore preview rows
  if (item.key === "__preview__") return "";

  // No overlay → normal
  if (!isOverlayActive) return "";

  // Affected by hovered adjustment → highlight
  if (item.originAdjustmentKey === activeAdjustmentKey) {
    return "bg-yellow-50 border-l-2 border-yellow-400";
  }

  // Not affected → fade
  return "opacity-60";
};


  /* ======================== UI ======================== */
  /* ======================== UI ======================== */
return (
  <div
    ref={ref}
    className="relative border rounded p-3 min-h-[220px] bg-white"
  >
    {/* ================= DROP HIGHLIGHT ================= */}
    {isOver && (
      <div
        className={`absolute inset-0 rounded pointer-events-none transition-colors ${
          canDrop ? "bg-blue-50" : "bg-red-50"
        }`}
      />
    )}

    <h3 className="relative text-center font-medium text-sm mb-2">
      Trading Account
    </h3>

    <div className="relative grid grid-cols-2 gap-4 text-xs">

      {/* ---------------- DR ---------------- */}
      <div className="flex flex-col">
        <div className="font-medium mb-1">Dr.</div>

        <div className="flex-1 space-y-0.5">
          {debit.map((item) => (
            <div
              key={item.key}
              className={`flex justify-between pointer-events-none transition-all ${rowClass(item)}`}
            >
              <span>{item.label}</span>
              <span>₹ {item.amount.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ---------------- CR ---------------- */}
      <div className="flex flex-col">
        <div className="font-medium mb-1">Cr.</div>

        <div className="flex-1 space-y-0.5">
          {credit.map((item) => (
            <div
              key={item.key}
              className={`flex justify-between pointer-events-none transition-all ${rowClass(item)}`}
            >
              <span>{item.label}</span>
              <span>₹ {item.amount.toLocaleString()}</span>
            </div>
          ))}

          {totals.result?.type === "Profit" && (
            <div className="flex justify-between font-medium pointer-events-none">
              <span>Gross Profit</span>
              <span>₹ {totals.result.amount.toLocaleString()}</span>
            </div>
          )}
        </div>
      </div>

      {/* ---------------- TOTALS (ALIGNED, NEVER FADE) ---------------- */}
      <div className="col-span-2 border-t pt-1 grid grid-cols-2 gap-4 font-medium">
        <div className="flex justify-between pointer-events-none">
          <span>Total</span>
          <span>₹ {totals.debit.toLocaleString()}</span>
        </div>

        <div className="flex justify-between pointer-events-none">
          <span>Total</span>
          <span>₹ {totals.credit.toLocaleString()}</span>
        </div>
      </div>
    </div>

    {error && (
      <div className="relative mt-2 text-xs text-red-600">
        ❌ {error}
      </div>
    )}
  </div>
);
}
