import { ALLOWED_ACCOUNTS } from "./accountingRules";
import { AccountType } from "../state/useFinalAccountsStore";
import { PLACEMENT_EXPLANATIONS } from "./explanations";

export function checkPlacement(
  itemKey: string,
  account: AccountType
): { allowed: boolean; reason?: string } {
  const allowedAccounts = ALLOWED_ACCOUNTS[itemKey];

  if (!allowedAccounts) {
    return { allowed: true };
  }

  if (allowedAccounts.includes(account)) {
    return { allowed: true };
  }

  return {
    allowed: false,
    reason: PLACEMENT_EXPLANATIONS[itemKey] ??
      "This item does not belong to this account."
  };
}
