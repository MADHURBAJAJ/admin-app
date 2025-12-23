import { AccountType } from "../state/useFinalAccountsStore";

type RuleMap = Record<string, AccountType[]>;

/**
 * ICAI-aligned basic placement rules
 */
export const ALLOWED_ACCOUNTS: RuleMap = {
  purchases: ["Trading"],
  sales: ["Trading"],
  wages: ["Trading"],
  rent: ["P&L"],
  debtors: ["BalanceSheet"],
  capital: ["BalanceSheet"]
};
