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

export default function BalanceSheet({ activeAdjustmentKey }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  /* ---------------- LOCAL UI STATE ---------------- */
  const [error, setError] = useState<string | null>(null);
  const [previewItem, setPreviewItem] = useState<any | null>(null);

  /* ---------------- STORE ---------------- */
  const placeItem = useFinalAccountsStore((s) => s.placeItem);
  const placements = useFinalAccountsStore((s) => s.placements);
  const appliedAdjustments = useFinalAccountsStore((s) => s.appliedAdjustments);

  /* ---------------- BASE ITEMS ---------------- */
  const bsItems = getAccountItems("BalanceSheet", placements, appliedAdjustments);

  /* ---------------- NET RESULT ---------------- */
  const tradingItems = getAccountItems("Trading", placements, appliedAdjustments);
  const tradingTotals = calculateTotals(tradingItems);

  const pnlItems = getAccountItems("P&L", placements, appliedAdjustments);
  const pnlTotals = calculateTotals([
    ...pnlItems,
    ...(tradingTotals.result?.type === "Profit"
      ? [
          {
            key: "gross_profit",
            label: "Gross Profit",
            amount: tradingTotals.result.amount,
            source: "Adjustment"
          } as AccountItem
        ]
      : [])
  ]);

  const finalItemsBase: AccountItem[] = [
    ...bsItems,
    ...(pnlTotals.result
      ? [
          {
            key: "net_result",
            label:
              pnlTotals.result.type === "Profit"
                ? "Add: Net Profit"
                : "Less: Net Loss",
            amount: pnlTotals.result.amount,
            source: "Adjustment"
          } as AccountItem
        ]
      : [])
  ];

  /* ---------------- PREVIEW MERGE ---------------- */
  const finalItems: AccountItem[] = previewItem
    ? [
        ...finalItemsBase,
        {
          key: "__preview__",
          label: previewItem.label,
          amount: previewItem.amount,
          source: "TB"
        }
      ]
    : finalItemsBase;

  const { debit, credit } = splitBySide(finalItems);
  const totals = calculateTotals(finalItems);

  /* ---------------- DND ---------------- */
  const [{ isOver, canDrop }, drop] = useDrop(() => ({
    accept: "TB_ITEM",

    canDrop: (item: any) => {
      if (placements[item.key]) return false;
      return checkPlacement(item.key, "BalanceSheet").allowed;
    },

    hover: (item: any) => {
      if (placements[item.key]) {
        setPreviewItem(null);
        setError(null);
        return;
      }

      const result = checkPlacement(item.key, "BalanceSheet");

      if (!result.allowed) {
        setPreviewItem(null);
        setError(result.reason ?? null);
        return;
      }

      setError(null);
      setPreviewItem(item);
    },

    drop: (item: any) => {
      setPreviewItem(null);
      setError(null);

      if (placements[item.key]) return;
      const result = checkPlacement(item.key, "BalanceSheet");
      if (!result.allowed) return;

      placeItem(item.key, "BalanceSheet");
    },

    collect: (monitor) => ({
      isOver: monitor.isOver({ shallow: true }),
      canDrop: monitor.canDrop()
    })
  }));

  useEffect(() => {
    if (!isOver) {
      setPreviewItem(null);
      setError(null);
    }
  }, [isOver]);

  drop(ref);

  const isOverlayActive = Boolean(activeAdjustmentKey);

const rowClass = (item: AccountItem) => {
  // Preview rows
  if (item.key === "__preview__") {
    return "opacity-50 border border-dashed px-1";
  }

  // No overlay active
  if (!isOverlayActive) return "";

  // Affected by hovered adjustment
  if (item.originAdjustmentKey === activeAdjustmentKey) {
    return "bg-yellow-50 border-l-2 border-yellow-400";
  }

  // Not affected → fade
  return "opacity-60";
};


  /* ======================== UI ======================== */
return (
  <div
    ref={ref}
    className="relative border rounded p-3 min-h-[260px] bg-white"
  >
    {isOver && (
      <div
        className={`absolute inset-0 rounded pointer-events-none transition-colors ${
          canDrop ? "bg-blue-50" : "bg-red-50"
        }`}
      />
    )}

    <h3 className="relative text-center font-medium text-sm mb-2">
      Balance Sheet
    </h3>

    <div className="relative grid grid-cols-2 gap-4 text-xs">

      {/* ================= ASSETS (DR) ================= */}
      <div>
        <div className="font-medium mb-1">Assets (Dr.)</div>

        <div className="space-y-0.5">
          {debit.map((item) => (
            <div
              key={item.key}
              className={`flex justify-between pointer-events-none transition-all ${rowClass(
                item
              )}`}
            >
              <span>{item.label}</span>
              <span>₹ {item.amount.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ================= LIABILITIES (CR) ================= */}
      <div>
        <div className="font-medium mb-1">Liabilities (Cr.)</div>

        <div className="space-y-0.5">
          {credit.map((item) => (
            <div
              key={item.key}
              className={`flex justify-between pointer-events-none transition-all ${rowClass(
                item
              )}`}
            >
              <span>{item.label}</span>
              <span>₹ {item.amount.toLocaleString()}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ================= TOTALS (NEVER FADE) ================= */}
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
      <div className="mt-2 text-xs text-red-600">
        ❌ {error}
      </div>
    )}
  </div>
);

}
