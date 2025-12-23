"use client";

import { useState } from "react";
import CollapsiblePanel from "./components/CollapsiblePanel";
import TrialBalancePanel from "./components/TrialBalancePanel";
import AdjustmentsPanel from "./components/AdjustmentsPanel";
import AccountsArea from "./components/AccountsArea";

export default function FinalAccountsActivity() {
  // ✅ STEP 2: hover state (UI-only)
  const [activeAdjustmentKey, setActiveAdjustmentKey] =
    useState<string | null>(null);

  return (
    <div className="max-w-7xl mx-auto p-4 space-y-4">
      {/* Trial Balance */}
      <CollapsiblePanel title="Trial Balance" defaultOpen={true}>
        <TrialBalancePanel />
      </CollapsiblePanel>

      {/* Adjustments */}
      <CollapsiblePanel title="Adjustments" defaultOpen={true}>
        <AdjustmentsPanel
          onHoverAdjustmentAction={setActiveAdjustmentKey}
        />
      </CollapsiblePanel>

      {/* Accounts */}
      <AccountsArea
        activeAdjustmentKey={activeAdjustmentKey}
      />
    </div>
  );
}
