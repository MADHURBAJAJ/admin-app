import { AccountItem } from "./getAccountItems";
import { ACCOUNT_NATURE } from "../config/accountNature";

export function splitBySide(items: AccountItem[]) {
  const debit: AccountItem[] = [];
  const credit: AccountItem[] = [];

  items.forEach((item) => {
    // 1️⃣ Try matching by key (TB items)
    let side = ACCOUNT_NATURE[item.key];

    // 2️⃣ Fallback to label (Adjustment items like "Closing Stock")
    if (!side) {
      side = ACCOUNT_NATURE[item.label];
    }

    // 3️⃣ Final fallback (safety)
    if (side === "Debit") {
      debit.push(item);
    } else if (side === "Credit") {
      credit.push(item);
    } else {
      // ⚠️ If no rule found, default to Debit (safe for visibility)
      debit.push(item);
    }
  });

  return { debit, credit };
}
