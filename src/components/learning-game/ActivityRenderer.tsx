"use client";

import { motion } from "framer-motion";
import type { ComponentType } from "react";
import type { GameLevelConfig } from "./types";

export type ActivityRendererProps = {
  level: GameLevelConfig;
  selected: string[];
  locked: boolean;
  onSelect: (option: string) => void;
};

function ChoiceActivity({ level, selected, locked, onSelect }: ActivityRendererProps) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {level.options.map((option, index) => {
        const active = selected.includes(option);
        return (
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            disabled={locked}
            aria-pressed={active}
            key={option}
            onClick={() => onSelect(option)}
            className={`min-h-16 rounded-2xl border-2 p-4 text-left text-sm font-semibold transition ${active ? "border-cyan-500 bg-cyan-50 text-cyan-950" : "border-slate-200 bg-white text-slate-700 hover:border-cyan-300 hover:bg-slate-50"}`}
          >
            <span className="mr-2 text-slate-400">{String.fromCharCode(65 + index)}.</span>{option}
          </motion.button>
        );
      })}
    </div>
  );
}

export const activityRegistry: Record<GameLevelConfig["type"], ComponentType<ActivityRendererProps>> = {
  choice: ChoiceActivity,
  "multi-choice": ChoiceActivity,
};

export default function ActivityRenderer(props: ActivityRendererProps) {
  const Renderer = activityRegistry[props.level.type];
  return <Renderer {...props} />;
}
