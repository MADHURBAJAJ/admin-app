import RationalNumbersDiscoveryGame from "@/components/activities/RationalNumbersDiscoveryGame";

export default function RationalNumbersActivityPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-cyan-50 via-white to-slate-100 px-4 py-10">
      <div className="mx-auto mb-6 max-w-3xl">
        <p className="text-sm font-semibold uppercase tracking-wider text-cyan-700">CBSE Mathematics · Grade 9</p>
        <h1 className="mt-2 text-3xl font-bold text-slate-950">Discovering Rational Numbers</h1>
        <p className="mt-2 text-slate-600">Find the pattern, build the rule, and apply what you discover.</p>
      </div>
      <RationalNumbersDiscoveryGame />
    </main>
  );
}
