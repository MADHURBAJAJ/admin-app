// components/AccountsPanel.tsx
import TradingAccount from "./TradingAccount";
import ProfitLossAccount from "./ProfitLossAccount";
import BalanceSheet from "./BalanceSheet";

export default function AccountsPanel() {
  return (
    <div className="border rounded bg-white p-4 space-y-4">
      <h2 className="font-medium">Final Accounts</h2>

      {/* pass activeAdjustmentKey down (null by default) to satisfy prop types */}
      <TradingAccount activeAdjustmentKey={null} />
      <ProfitLossAccount activeAdjustmentKey={null} />
      <BalanceSheet activeAdjustmentKey={null} />
    </div>
  );
}
