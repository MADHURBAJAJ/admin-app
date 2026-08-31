import EquivalentRationalNumbersGame from "@/components/activities/equivalent-fractions/EquivalentRationalNumbersGame";

export default function EquivalentRationalNumbersActivityPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-amber-50 via-white to-cyan-50 px-4 py-10">
      <div className="mx-auto mb-6 max-w-5xl">
        <p className="text-sm font-bold uppercase tracking-wider text-amber-700">CBSE Mathematics · Grade 9</p>
        <h1 className="mt-2 text-3xl font-black text-slate-950">Equivalent Rational Numbers</h1>
        <p className="mt-2 text-slate-600">See, transform and explain how different fractions can represent the same value.</p>
      </div>
      <EquivalentRationalNumbersGame />
    </main>
  );
}
