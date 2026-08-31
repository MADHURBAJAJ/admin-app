"use client";

import LearningGame from "@/components/learning-game/LearningGame";
import { rationalNumbersDiscoveryConfig } from "@/components/learning-game/configs/rationalNumbersDiscovery";

export default function RationalNumbersDiscoveryGame({ initialStep = 0 }: { initialStep?: number }) {
  return <LearningGame config={rationalNumbersDiscoveryConfig} initialLevel={initialStep} />;
}
