"use client";

import TBItemCard from "./TBItemCard";
import { TRIAL_BALANCE_ITEMS } from "../data/mockGameData";
import { ACCOUNT_NATURE } from "../config/accountNature";
import type { AccountSide } from "../config/accountNature";

type TBItemWithSide = {
  key: string;
  label: string;
  amount: number;
  side: "Dr" | "Cr";
};

function toDrCr(side: AccountSide): "Dr" | "Cr" {
  return side === "Debit" ? "Dr" : "Cr";
}

export default function TrialBalancePanel() {
  const items: TBItemWithSide[] = TRIAL_BALANCE_ITEMS.map((item) => ({
    ...item,
    side: toDrCr(ACCOUNT_NATURE[item.key])
  }));

  return (
    <div className="border rounded overflow-hidden bg-white">
      {/* Sticky Header */}
      <div className="grid grid-cols-[1fr_40px_90px] px-2 py-1 text-xs font-medium bg-gray-50 border-b sticky top-0 z-10">
        <span>Particulars</span>
        <span className="text-center">Dr / Cr</span>
        <span className="text-right">Amount</span>
      </div>

      {/* TB Items (3 per row) */}
<div className="max-h-[260px] overflow-y-auto p-2">
  <div className="grid grid-cols-3 gap-2">
    {items.map((item) => (
      <TBItemCard key={item.key} item={item} />
    ))}
  </div>
</div>

    </div>
  );
}
