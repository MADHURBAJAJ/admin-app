export type ActivityDeckId = "rational" | "repeating" | "equivalent";

export type ActivitySlide = { label: string; step: number };

export type ConceptActivity = {
  id: ActivityDeckId;
  title: string;
  description: string;
  accent: "cyan" | "violet" | "amber";
  conceptPattern: RegExp;
  slides?: ActivitySlide[];
};

export const activityCatalog: ConceptActivity[] = [
  {
    id: "rational",
    title: "Rational Numbers Discovery",
    description: "Discover p/q, denominator restrictions, classifications and equivalent fractions.",
    accent: "cyan",
    conceptPattern: /rational\s+numbers?/i,
    slides: [
      { label: "Fraction patterns", step: 0 },
      { label: "Integers as fractions", step: 1 },
      { label: "Terminating decimals", step: 2 },
      { label: "Denominator restrictions", step: 3 },
      { label: "Identifying rational numbers", step: 6 },
      { label: "Equivalent fractions", step: 10 },
      { label: "Reasoning challenges", step: 7 },
    ],
  },
  {
    id: "repeating",
    title: "Repeating Decimals Lab",
    description: "Animated algebra, classification, voice reflection and the 0.999… proof.",
    accent: "violet",
    conceptPattern: /rational\s+numbers?/i,
  },
  {
    id: "equivalent",
    title: "Equivalent Rational Numbers",
    description: "Area models, balance scales, number lines, fraction machines and a transformation playground.",
    accent: "amber",
    conceptPattern: /rational\s+numbers?/i,
  },
];

export function getConceptActivities(conceptTitle: string) {
  return activityCatalog.filter((activity) => activity.conceptPattern.test(conceptTitle));
}
