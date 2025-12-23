export type AccountSide = "Debit" | "Credit";

/**
 * ICAI-aligned account nature mapping
 */
export const ACCOUNT_NATURE: Record<string, AccountSide> = {
  purchases: "Debit",
  wages: "Debit",
  carriage: "Debit",

  sales: "Credit",

  rent: "Debit",
  salary: "Debit",

  capital: "Credit",

  "Closing Stock": "Credit"
};
