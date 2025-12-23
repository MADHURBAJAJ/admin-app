"use client";

import { ADJUSTMENTS } from "../data/adjustments";
import { useFinalAccountsStore } from "../state/useFinalAccountsStore";

/* ---------------- PROPS ---------------- */
type Props = {
  onHoverAdjustmentAction: (key: string | null) => void;
};

export default function AdjustmentsPanel({ onHoverAdjustmentAction }: Props) {
  const appliedAdjustments =
    useFinalAccountsStore((state) => state.appliedAdjustments) ?? [];

  const applyAdjustment = useFinalAccountsStore(
    (state) => state.applyAdjustment
  );

  const isAdjustmentApplied = useFinalAccountsStore(
    (state) => state.isAdjustmentApplied
  );

  return (
    <div className="border rounded bg-white p-4">
      <h2 className="font-medium mb-2">Adjustments</h2>

      {ADJUSTMENTS.map((adj) => {
        const applied = isAdjustmentApplied(adj.key);

        return (
          <div
            key={adj.key}
            className="border rounded p-2 mb-2 text-sm"
            onMouseEnter={() => onHoverAdjustmentAction(adj.key)}
            onMouseLeave={() => onHoverAdjustmentAction(null)}
          >
            <div className="flex items-center justify-between">
              <span>{adj.text}</span>

              <button
                disabled={applied}
                onClick={() => applyAdjustment(adj.key)}
                className={`text-xs px-2 py-1 rounded transition ${
                  applied
                    ? "bg-gray-200 cursor-not-allowed text-gray-600"
                    : "bg-blue-600 text-white hover:bg-blue-700"
                }`}
              >
                {applied ? "Applied" : "Apply"}
              </button>
            </div>

            <div className="mt-1 text-xs text-gray-500">
              {adj.effects.map((effect, idx) => (
                <div key={idx}>
                  ↳ {effect.label} → {effect.account}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
