import RepeatingDecimalsGame from "@/components/activities/RepeatingDecimalsGame";

export default function RepeatingDecimalsActivityPage() {
  return (
    <main className="min-h-screen bg-gradient-to-b from-violet-50 via-white to-cyan-50 px-4 py-10">
      <div className="mx-auto mb-6 max-w-4xl">
        <p className="text-sm font-bold uppercase tracking-wider text-violet-700">CBSE Mathematics · Grade 9</p>
        <h1 className="mt-2 text-3xl font-black text-slate-950">Repeating Decimals Lab</h1>
        <p className="mt-2 text-slate-600">Experiment with patterns, build the algebra, and discover why repeating decimals are rational.</p>
      </div>
      <RepeatingDecimalsGame />
    </main>
  );
}
