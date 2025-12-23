"use client";

import TradingAccount from "./TradingAccount";
import ProfitLossAccount from "./ProfitLossAccount";
import BalanceSheet from "./BalanceSheet";

/* ---------------- PROPS ---------------- */
type Props = {
  activeAdjustmentKey: string | null;
};

export default function AccountsArea({ activeAdjustmentKey }: Props) {
  return (
    <div className="bg-white border rounded p-4 space-y-6">
      
      {/* ================= TOP ROW ================= */}
      <div className="grid grid-cols-2 gap-6">
        <TradingAccount activeAdjustmentKey={activeAdjustmentKey} />
        <ProfitLossAccount activeAdjustmentKey={activeAdjustmentKey} />
      </div>

      {/* ================= BALANCE SHEET (CENTERED) ================= */}
      <div className="flex justify-center">
        <div className="w-1/2">
          <BalanceSheet activeAdjustmentKey={activeAdjustmentKey} />
        </div>
      </div>

    </div>
  );
}
