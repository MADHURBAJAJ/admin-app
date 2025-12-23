import { ADJUSTMENTS } from "../data/adjustments";
import { TRIAL_BALANCE_ITEMS } from "../data/mockGameData";
import { AccountType } from "../state/useFinalAccountsStore";

type PlacementMap = Record<string, AccountType>;

export type AccountItem = {
  key: string;
  label: string;
  amount: number;
  source: "TB" | "Adjustment";

  // ✅ NEW: used only for adjustment-wise overlay
  originAdjustmentKey?: string;
};

const TB_MAP = Object.fromEntries(
  TRIAL_BALANCE_ITEMS.map((i) => [i.key, i])
);

export function getAccountItems(
  account: AccountType,
  placements: PlacementMap,
  appliedAdjustments: string[]
): AccountItem[] {
  const items: AccountItem[] = [];

  /* ---------------- TRIAL BALANCE ITEMS ---------------- */
  Object.entries(placements).forEach(([key, acc]) => {
    if (acc === account) {
      const tbItem = TB_MAP[key];
      if (!tbItem) return;

      items.push({
        key,
        label: tbItem.label,
        amount: tbItem.amount,
        source: "TB"
        // ❌ no originAdjustmentKey for TB items
      });
    }
  });

  /* ---------------- ADJUSTMENT EFFECTS ---------------- */
  ADJUSTMENTS.forEach((adj) => {
    if (!appliedAdjustments.includes(adj.key)) return;

    adj.effects.forEach((effect) => {
      if (effect.account === account) {
        items.push({
          key: `${adj.key}_${effect.label}`,
          label: effect.label,
          amount: effect.amount,
          source: "Adjustment",

          // ✅ origin tagging (core of Step 1)
          originAdjustmentKey: adj.key
        });
      }
    });
  });

  return items;
}
