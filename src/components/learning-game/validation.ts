import type { GameLevelConfig } from "./types";

export function sameAnswers(actual: string[], expected: string[]) {
  return [...actual].sort().join("\u0000") === [...expected].sort().join("\u0000");
}

export function validateLevelAnswer(level: GameLevelConfig, selected: string[]) {
  return sameAnswers(selected, level.correct);
}

export function validateGameConfig(levels: GameLevelConfig[]) {
  const ids = new Set<string>();
  for (const level of levels) {
    if (!level.id || ids.has(level.id)) throw new Error(`Duplicate or missing game level id: ${level.id}`);
    ids.add(level.id);
    if (!level.options.length || !level.correct.length) throw new Error(`Level ${level.id} requires options and answers.`);
    if (level.correct.some((answer) => !level.options.includes(answer))) throw new Error(`Level ${level.id} has an answer missing from options.`);
  }
}
