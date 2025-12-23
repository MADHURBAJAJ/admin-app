import { AccountItem } from "./getAccountItems";
import { ACCOUNT_NATURE } from "../config/accountNature";

export function calculateTotals(items: AccountItem[]) {
  let debit = 0;
  let credit = 0;

  items.forEach((item) => {
    const nature = ACCOUNT_NATURE[item.label];

    if (nature === "Debit") {
      debit += item.amount;
    } else if (nature === "Credit") {
      credit += item.amount;
    }
  });

  return {
    debit,
    credit,
    difference: Math.abs(debit - credit),
    result:
      credit > debit
        ? { type: "Profit", amount: credit - debit }
        : debit > credit
        ? { type: "Loss", amount: debit - credit }
        : null
  };
}
