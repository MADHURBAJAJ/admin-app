import { AccountType } from "../state/useFinalAccountsStore";

export type AdjustmentEffect = {
  account: AccountType;
  label: string;
  amount: number;
};

export type Adjustment = {
  key: string;
  text: string;
  effects: AdjustmentEffect[];
};

export const ADJUSTMENTS: Adjustment[] = [
  {
    key: "closing_stock",
    text: "Closing stock valued at ₹75,000",
    effects: [
      { account: "Trading", label: "Closing Stock", amount: 75000 },
      { account: "BalanceSheet", label: "Closing Stock", amount: 75000 }
    ]
  }
];
