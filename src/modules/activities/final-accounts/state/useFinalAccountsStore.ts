// src/modules/activities/final-accounts/state/useFinalAccountsStore.ts
import { create } from "zustand";

/**
 * Accounts where a Trial Balance item can be placed
 */
export type AccountType = "Trading" | "P&L" | "BalanceSheet";

export type FinalAccountsState = {
  /* Trial Balance placements */
  placements: Record<string, AccountType>;
  placeItem: (itemKey: string, account: AccountType) => void;
  isPlaced: (itemKey: string) => boolean;

  /* Adjustments */
  appliedAdjustments: string[];
  applyAdjustment: (adjustmentKey: string) => void;
  isAdjustmentApplied: (adjustmentKey: string) => boolean;
};

export const useFinalAccountsStore = create<FinalAccountsState>((set, get) => ({
  /* ---------------- Trial Balance ---------------- */

  placements: {},

  placeItem: (itemKey: string, account: AccountType) =>
    set((state) => ({
      placements: {
        ...state.placements,
        [itemKey]: account
      }
    })),

  isPlaced: (itemKey: string) => {
    return Boolean(get().placements[itemKey]);
  },

  /* ---------------- Adjustments ---------------- */

  appliedAdjustments: [],

  applyAdjustment: (adjustmentKey: string) =>
    set((state) => {
      if (state.appliedAdjustments.includes(adjustmentKey)) {
        return state; // prevent duplicates
      }

      return {
        appliedAdjustments: [
          ...state.appliedAdjustments,
          adjustmentKey
        ]
      };
    }),

  isAdjustmentApplied: (adjustmentKey: string) => {
    return get().appliedAdjustments.includes(adjustmentKey);
  }
}));
