export type CurriculumContext = {
  course: string;
  level: string;
  subject: string;
};

export type VisualConfig =
  | { type: "fraction-rule" }
  | { type: "repeating-pattern"; digit?: string }
  | { type: "fraction-grid"; numerator: number; denominator: number }
  | { type: "repeating-proof"; digit: string; fraction: string }
  | { type: "area-model"; numerator: number; denominator: number };

export type ChoiceLevelConfig = {
  id: string;
  type: "choice" | "multi-choice";
  title: string;
  prompt: string;
  instruction?: string;
  options: string[];
  correct: string[];
  hints: string[];
  explanation: string;
  visual?: VisualConfig;
  examples?: string[];
};

export type GameLevelConfig = ChoiceLevelConfig;

export type LearningGameConfig = {
  id: string;
  title: string;
  description: string;
  curriculum: CurriculumContext;
  storageKey: string;
  rewards?: { xp: number; stars: number; coins: number };
  completionMessage: string;
  levels: GameLevelConfig[];
};

export type GameProgress = {
  unlocked: number;
  xp: number;
  stars: number;
  coins: number;
  streak: number;
};
