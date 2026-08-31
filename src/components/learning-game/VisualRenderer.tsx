import type { VisualConfig } from "./types";

export default function VisualRenderer({ visual }: { visual?: VisualConfig }) {
  if (visual?.type === "fraction-grid" || visual?.type === "area-model") {
    return <div className="text-center"><div className="mx-auto grid h-36 w-36 grid-cols-3 gap-1 rounded-2xl bg-white/20 p-2 shadow-lg">{Array.from({ length: visual.denominator }, (_, index) => <div key={index} className={`rounded-md border border-white/70 ${index < visual.numerator ? "bg-amber-300" : "bg-white/20"}`} />)}</div><div className="mt-3 rounded-full bg-slate-950/30 px-3 py-1 text-sm font-bold">{visual.numerator} of {visual.denominator} equal parts</div></div>;
  }
  if (visual?.type === "repeating-pattern") {
    const digit = visual.digit || "4";
    return <div className="text-center"><div className="rounded-2xl bg-white/15 px-5 py-6 font-mono text-2xl font-bold shadow-lg">0.<span className="border-t-2 border-amber-300 text-amber-200">{digit.repeat(6)}</span>…</div><div className="mt-3 flex justify-center gap-1">{Array.from({ length: 5 }, (_, index) => <span key={index} className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20 font-bold">{digit}</span>)}</div><p className="mt-2 text-xs font-semibold">The pattern never stops</p></div>;
  }
  if (visual?.type === "repeating-proof") {
    return <div className="rounded-2xl bg-white/15 p-5 text-left font-mono text-lg font-bold leading-9 shadow-lg"><div>x = 0.{visual.digit.repeat(3)}…</div><div>10x = {visual.digit}.{visual.digit.repeat(3)}…</div><div className="border-b-2 border-white pb-1">10x − x</div><div className="text-amber-200">9x = {visual.digit}</div><div className="text-amber-200">x = {visual.fraction}</div></div>;
  }
  return <div className="text-center"><div className="mx-auto grid h-28 w-28 grid-rows-2 overflow-hidden rounded-2xl border-2 border-white bg-white/15 shadow-lg"><div className="flex items-center justify-center border-b-2 border-white text-3xl font-bold">p</div><div className="flex items-center justify-center text-3xl font-bold">q</div></div><div className="mt-3 rounded-full bg-slate-950/30 px-3 py-1 text-sm font-bold">q ≠ 0</div></div>;
}
