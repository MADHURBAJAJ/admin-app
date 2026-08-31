export type Fraction = { numerator: number; denominator: number };

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x || 1;
}

export function simplify(fraction: Fraction): Fraction {
  const divisor = gcd(fraction.numerator, fraction.denominator);
  return { numerator: fraction.numerator / divisor, denominator: fraction.denominator / divisor };
}

export function equivalent(a: Fraction, b: Fraction): boolean {
  return a.denominator !== 0 && b.denominator !== 0 && a.numerator * b.denominator === b.numerator * a.denominator;
}

export function formatFraction(fraction: Fraction): string {
  return `${fraction.numerator}/${fraction.denominator}`;
}

export function transform(fraction: Fraction, operation: "multiply" | "divide", value: number): Fraction | null {
  if (!Number.isInteger(value) || value === 0) return null;
  if (operation === "multiply") return { numerator: fraction.numerator * value, denominator: fraction.denominator * value };
  if (fraction.numerator % value || fraction.denominator % value) return null;
  return { numerator: fraction.numerator / value, denominator: fraction.denominator / value };
}
