"use client";

import { AnimatePresence, motion, Reorder } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { Check, ChevronRight, Coins, Lightbulb, Loader2, Lock, MessageCircleQuestion, Mic, Send, Star, Trophy, X } from "lucide-react";

type RewardState = { xp: number; stars: number; coins: number; streak: number };
type Feedback = { kind: "correct" | "wrong"; text: string } | null;

const LEVELS = [
  "Spot the Pattern",
  "Choose the Multiplier",
  "Build the Algebra",
  "Solve It Yourself",
  "Classification Game",
  "Error Detective",
  "Explain the Rule",
  "Challenge Mode",
];

const CONFETTI = Array.from({ length: 22 }, (_, index) => ({
  id: index,
  left: `${(index * 37) % 100}%`,
  color: ["#22d3ee", "#a78bfa", "#fbbf24", "#34d399", "#fb7185"][index % 5],
}));

function playTone(success: boolean) {
  try {
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = success ? 620 : 210;
    oscillator.type = success ? "sine" : "triangle";
    gain.gain.setValueAtTime(0.08, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.22);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.22);
  } catch {
    // Sound is an enhancement; browser audio restrictions should not block play.
  }
}

function ProgressTracker({ level, unlocked, onSelect }: { level: number; unlocked: number; onSelect: (level: number) => void }) {
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-8" aria-label={`Level ${level + 1} of ${LEVELS.length}`}>
      {LEVELS.map((name, index) => {
        const locked = index > unlocked;
        const complete = index < unlocked && index !== level;
        return (
          <button
            type="button"
            key={name}
            title={locked ? `${name} is locked` : `Go to level ${index + 1}: ${name}`}
            aria-label={locked ? `Level ${index + 1}, ${name}, locked` : `Go to level ${index + 1}, ${name}`}
            aria-current={index === level ? "step" : undefined}
            disabled={locked}
            onClick={() => onSelect(index)}
            className={`flex min-h-11 items-center justify-center rounded-xl border text-xs font-bold transition ${index === level ? "border-cyan-300 bg-cyan-400 text-slate-950 ring-2 ring-cyan-200 ring-offset-2 ring-offset-slate-950" : complete ? "border-emerald-400 bg-emerald-500 text-white hover:bg-emerald-400" : locked ? "cursor-not-allowed border-white/10 bg-white/5 text-slate-500" : "border-white/20 bg-white/10 text-white hover:border-cyan-300 hover:bg-white/20"}`}
          >
            {locked ? <Lock className="h-3.5 w-3.5" /> : complete ? <Check className="h-4 w-4" /> : index + 1}
          </button>
        );
      })}
    </div>
  );
}

function RewardBar({ rewards }: { rewards: RewardState }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs font-bold">
      <span className="rounded-full bg-violet-100 px-3 py-1.5 text-violet-800">XP {rewards.xp}</span>
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1.5 text-amber-800"><Star className="h-3.5 w-3.5 fill-current" /> {rewards.stars}</span>
      <span className="inline-flex items-center gap-1 rounded-full bg-yellow-100 px-3 py-1.5 text-yellow-800"><Coins className="h-3.5 w-3.5" /> {rewards.coins}</span>
      <span className="rounded-full bg-rose-100 px-3 py-1.5 text-rose-800">Combo {rewards.streak}×</span>
    </div>
  );
}

function HintBox({ hints, hintIndex, onHint }: { hints: string[]; hintIndex: number; onHint: () => void }) {
  return (
    <div>
      <button type="button" onClick={onHint} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-amber-700 hover:bg-amber-50">
        <Lightbulb className="h-4 w-4" /> Hint {Math.min(hintIndex + 1, hints.length)}/{hints.length}
      </button>
      {hintIndex >= 0 && <motion.div initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">{hints[Math.min(hintIndex, hints.length - 1)]}</motion.div>}
    </div>
  );
}

function ChoiceGrid({ options, onChoose }: { options: string[]; onChoose: (value: string) => void }) {
  return <div className="grid gap-3 sm:grid-cols-2">{options.map((option) => <motion.button whileTap={{ scale: 0.97 }} key={option} onClick={() => onChoose(option)} className="min-h-14 rounded-2xl border-2 border-slate-200 bg-white p-4 text-left font-semibold text-slate-800 hover:border-cyan-400 hover:bg-cyan-50">{option}</motion.button>)}</div>;
}

function SpotPattern({ answer }: { answer: (correct: boolean, text: string) => void }) {
  const examples = [
    { decimal: "0.7777…", options: ["7", "77", "777"], correct: "7" },
    { decimal: "0.454545…", options: ["4", "45", "454"], correct: "45" },
    { decimal: "0.123123…", options: ["12", "123", "1231"], correct: "123" },
    { decimal: "0.428571428571…", options: ["428", "571", "428571"], correct: "428571" },
  ];
  const [index, setIndex] = useState(0);
  const item = examples[index];
  return <div className="space-y-5"><p className="text-sm text-slate-600">Tap the smallest block of digits that repeats.</p><div className="rounded-3xl bg-slate-950 p-7 text-center font-mono text-4xl font-black tracking-widest text-cyan-300">{item.decimal}</div><ChoiceGrid options={item.options} onChoose={(value) => { if (value !== item.correct) return answer(false, "Look for the shortest group that repeats in exactly the same order."); if (index < examples.length - 1) { answer(true, `Yes—${item.correct} repeats. Its length is ${item.correct.length}.`); window.setTimeout(() => setIndex((v) => v + 1), 650); } else answer(true, "You can now identify repeating blocks of different lengths."); }} /></div>;
}

function MultiplierSelector({ answer }: { answer: (correct: boolean, text: string) => void }) {
  const [blockLength, setBlockLength] = useState(2);
  const correct = String(10 ** blockLength);
  return <div className="space-y-6"><div className="rounded-2xl bg-indigo-50 p-5"><p className="text-sm font-semibold text-indigo-700">Repeating block</p><p className="mt-2 font-mono text-3xl font-black">0.{blockLength === 1 ? "7" : blockLength === 2 ? "2727" : "123123"}…</p><p className="mt-2 text-sm">Block length = <b>{blockLength}</b></p></div><p className="font-semibold">Which multiplier moves one complete repeating block left of the decimal?</p><ChoiceGrid options={["10", "100", "1000", "10000"]} onChoose={(value) => { const ok = value === correct; answer(ok, ok ? `${correct} = 10^${blockLength}, so the decimal shifts ${blockLength} places.` : `That shifts the decimal a different number of places.`); if (ok && blockLength < 3) window.setTimeout(() => setBlockLength((v) => v + 1), 700); }} /><motion.div key={blockLength} initial={{ x: -30, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="font-mono text-sm text-slate-600">x = 0.{blockLength === 1 ? "777…" : blockLength === 2 ? "272727…" : "123123…"}<br />{correct}x = {blockLength === 1 ? "7.777…" : blockLength === 2 ? "27.2727…" : "123.123…"}</motion.div></div>;
}

const EQUATION_ORDER = ["x = 0.272727…", "100x = 27.272727…", "99x = 27", "x = 27/99", "x = 3/11"];
function AlgebraBuilder({ answer }: { answer: (correct: boolean, text: string) => void }) {
  const [cards, setCards] = useState([EQUATION_ORDER[2], EQUATION_ORDER[0], EQUATION_ORDER[4], EQUATION_ORDER[1], EQUATION_ORDER[3]]);
  return <div className="space-y-4"><p className="text-sm text-slate-600">Drag the cards into a logical order, then check your proof.</p><Reorder.Group axis="y" values={cards} onReorder={setCards} className="space-y-2">{cards.map((card) => <Reorder.Item value={card} key={card} className="cursor-grab rounded-xl border-2 border-indigo-200 bg-white p-4 font-mono font-bold shadow-sm active:cursor-grabbing">⠿ {card}</Reorder.Item>)}</Reorder.Group><button onClick={() => answer(cards.every((card, i) => card === EQUATION_ORDER[i]), cards.every((card, i) => card === EQUATION_ORDER[i]) ? "The repeating tails align and disappear during subtraction." : "Start by naming the decimal x, then shift one complete repeating block.")} className="min-h-11 rounded-xl bg-indigo-600 px-5 py-2 font-bold text-white">Check order</button></div>;
}

function SolveLevel({ answer }: { answer: (correct: boolean, text: string) => void }) {
  const tasks = [{ q: "0.333…", a: "1/3", options: ["1/3", "3/10", "3/9"] }, { q: "0.777…", a: "7/9", options: ["7/10", "7/9", "9/7"] }, { q: "0.232323…", a: "23/99", options: ["23/90", "23/99", "2323/100"] }, { q: "1.666…", a: "5/3", options: ["16/10", "5/3", "16/9"] }];
  const [index, setIndex] = useState(0); const item = tasks[index];
  return <div className="space-y-5"><div className="rounded-3xl bg-emerald-50 p-6 text-center"><p className="text-sm text-emerald-700">Convert to a fraction</p><p className="mt-2 font-mono text-4xl font-black">{item.q}</p></div><ChoiceGrid options={item.options} onChoose={(value) => { const ok = value === item.a; answer(ok, ok ? `${item.q} = ${item.a}.` : "Align the full repeating block before subtracting."); if (ok && index < tasks.length - 1) window.setTimeout(() => setIndex((v) => v + 1), 650); }} /></div>;
}

function ClassificationLevel({ answer }: { answer: (correct: boolean, text: string) => void }) {
  const cards = [{ v: "0.25", a: "Terminating" }, { v: "0.121212…", a: "Repeating" }, { v: "π", a: "Non-repeating" }, { v: "√2", a: "Non-repeating" }, { v: "0.1001000100001…", a: "Non-repeating" }, { v: "3/8", a: "Terminating" }, { v: "2/11", a: "Repeating" }, { v: "0.999…", a: "Repeating" }];
  const [index, setIndex] = useState(0); const card = cards[index];
  return <div className="space-y-6"><motion.div key={card.v} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mx-auto max-w-xs rounded-3xl bg-gradient-to-br from-cyan-500 to-indigo-600 p-8 text-center font-mono text-4xl font-black text-white shadow-xl">{card.v}</motion.div><div className="grid gap-3 sm:grid-cols-3">{["Terminating", "Repeating", "Non-repeating"].map((basket) => <button key={basket} onClick={() => { const ok = basket === card.a; answer(ok, ok ? `${card.v} belongs in ${basket}.` : "Check whether the decimal stops or repeats a fixed block."); if (ok && index < cards.length - 1) window.setTimeout(() => setIndex((v) => v + 1), 550); }} className="min-h-20 rounded-2xl border-2 border-dashed border-cyan-300 bg-cyan-50 font-bold text-cyan-900 hover:bg-cyan-100">{basket}</button>)}</div></div>;
}

function ErrorDetective({ answer }: { answer: (correct: boolean, text: string) => void }) {
  const steps = ["x = 0.272727…", "10x = 2.72727…", "9x = 2.45", "x = 2.45/9"];
  return <div className="space-y-3"><p className="text-sm text-slate-600">A student made a mistake. Tap the first incorrect line.</p>{steps.map((step, index) => <motion.button whileTap={{ x: index === 1 ? 0 : 8 }} key={step} onClick={() => answer(index === 1, index === 1 ? "The repeating block has length 2, so multiply by 100—not 10." : "This line follows from an earlier mistake. Find where the method first goes wrong.")} className="block w-full rounded-xl border-2 border-slate-200 bg-white p-4 text-left font-mono font-bold hover:border-rose-300">Step {index + 1}: {step}</motion.button>)}</div>;
}

function ExplainRule({ answer }: { answer: (correct: boolean, text: string) => void }) {
  const [text, setText] = useState("");
  const evaluate = () => { const normalized = text.toLowerCase(); const ok = (normalized.includes("repeat") || normalized.includes("block")) && (normalized.includes("subtract") || normalized.includes("cancel")); answer(ok, ok ? "Strong explanation: you connected alignment with cancellation." : "Mention how shifting aligns identical repeating tails and subtraction cancels them."); };
  const startVoice = () => { const Recognition = (window as typeof window & { webkitSpeechRecognition?: new () => { lang: string; start: () => void; onresult: (event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void } }).webkitSpeechRecognition; if (!Recognition) return answer(false, "Voice input is not supported in this browser. You can type your explanation."); const recognition = new Recognition(); recognition.lang = "en-IN"; recognition.onresult = (event) => setText(event.results[0][0].transcript); recognition.start(); };
  return <div className="space-y-4"><div className="rounded-2xl bg-violet-50 p-5"><p className="font-bold">Why does subtraction remove the repeating digits?</p><p className="mt-1 text-sm text-violet-700">Explain in your own words. You may type or speak.</p></div><textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} className="w-full rounded-2xl border-2 border-violet-200 p-4 outline-none focus:border-violet-500" placeholder="The multiplier moves… Then subtraction…" /><div className="flex flex-wrap gap-2"><button onClick={startVoice} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-violet-200 px-4 font-bold text-violet-700"><Mic className="h-4 w-4" /> Speak</button><button onClick={evaluate} disabled={!text.trim()} className="min-h-11 rounded-xl bg-violet-600 px-5 font-bold text-white disabled:opacity-40">Check my explanation</button></div></div>;
}

function ChallengeMode({ answer }: { answer: (correct: boolean, text: string) => void }) {
  const [zoom, setZoom] = useState(3);
  const [proofDone, setProofDone] = useState(false);
  const decimal = `0.${"9".repeat(zoom)}`;
  if (!proofDone) return <div className="space-y-6"><div className="rounded-3xl bg-slate-950 p-6 text-white"><p className="text-sm font-bold text-amber-300">Special challenge: infinite zoom</p><div className="relative mt-7 h-16"><div className="absolute top-7 h-1 w-full bg-slate-600" /><motion.div animate={{ left: `${(Number(decimal) * 92)}%` }} className="absolute top-4 h-7 w-7 -translate-x-1/2 rounded-full border-4 border-white bg-amber-400" /><span className="absolute left-0 top-10 text-xs">0</span><span className="absolute right-0 top-10 text-xs">1</span></div><p className="mt-5 text-center font-mono text-4xl font-black">{decimal}</p><input aria-label="Number of nines" type="range" min={1} max={8} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="mt-5 w-full" /></div><p className="font-semibold">As more 9s are added, what happens?</p><ChoiceGrid options={["The number moves beyond 1", "The gap to 1 becomes smaller", "The number moves toward 0"]} onChoose={(value) => { const ok = value === "The gap to 1 becomes smaller"; answer(ok, ok ? "The gap is 1/10, then 1/100, then 1/1000—and keeps shrinking." : "Watch the point as you add more 9s."); if (ok) window.setTimeout(() => setProofDone(true), 700); }} /></div>;
  return <div className="space-y-5"><div className="rounded-3xl bg-amber-50 p-6 font-mono text-xl font-bold leading-10"><div>x = 0.999…</div><div>10x = 9.999…</div><div className="border-b-2 border-amber-500">10x − x = 9.999… − 0.999…</div><div>9x = 9</div></div><p className="font-semibold">What must x equal?</p><ChoiceGrid options={["0.9", "0.99", "1", "It has no value"]} onChoose={(value) => answer(value === "1", value === "1" ? "Exactly: 9x = 9, so x = 1. Therefore 0.999… and 1 are the same number." : "Use the equation 9x = 9.")} /></div>;
}

export default function RepeatingDecimalsGame() {
  const [level, setLevel] = useState(0);
  const [unlocked, setUnlocked] = useState(0);
  const [rewards, setRewards] = useState<RewardState>({ xp: 0, stars: 0, coins: 0, streak: 0 });
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [hintIndex, setHintIndex] = useState(-1);
  const [levelComplete, setLevelComplete] = useState(false);
  const [confetti, setConfetti] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [askInput, setAskInput] = useState("");
  const [askAnswer, setAskAnswer] = useState("");
  const [askLoading, setAskLoading] = useState(false);

  const hints = useMemo(() => [
    ["Which digits appear again?", "Find the shortest block that repeats in the same order.", "Compare the first block with the digits immediately after it."],
    ["Count the digits in the repeating block.", "One digit needs 10, two need 100, three need 1000.", "Use 10 raised to the block length."],
    ["Begin by naming the decimal x.", "Shift one complete repeating block.", "Subtract only after the repeating tails align."],
    ["Write x and then shift the full block.", "Subtract to remove the repeating tail.", "Simplify the resulting fraction at the end."],
    ["Does it stop?", "If it does not stop, does one fixed block repeat?", "A changing pattern is non-repeating."],
    ["Find the first line where the method changes incorrectly.", "The block has two digits.", "A two-digit block requires multiplying by 100."],
    ["Use the words shift, align and repeat.", "What happens to identical tails during subtraction?", "Explain that subtraction cancels aligned repeating parts."],
    ["Move the slider and watch the distance from 1.", "The gap becomes 1/10, 1/100, 1/1000…", "Use x = 0.999… and subtract x from 10x."],
  ][level], [level]);

  useEffect(() => {
    const saved = window.localStorage.getItem("repeating-decimals-progress");
    if (!saved) return;
    try { const state = JSON.parse(saved); setUnlocked(Math.min(Number(state.unlocked) || 0, 7)); setRewards(state.rewards || rewards); } catch { /* ignore invalid local progress */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { window.localStorage.setItem("repeating-decimals-progress", JSON.stringify({ unlocked, rewards })); }, [unlocked, rewards]);

  function respond(correct: boolean, text: string) {
    playTone(correct);
    setFeedback({ kind: correct ? "correct" : "wrong", text });
    setRewards((current) => ({ ...current, streak: correct ? current.streak + 1 : 0 }));
    if (!correct) return;
    // Completing the final task on each level is intentionally forgiving: exploration has no penalty.
    const completionSignals = [level === 0 && text.includes("different lengths"), level === 1 && text.includes("10^3"), level === 2, level === 3 && text.includes("1.666"), level === 4 && text.includes("0.999"), level === 5, level === 6, level === 7 && text.includes("same number")];
    if (!completionSignals[level]) return;
    setLevelComplete(true);
    setConfetti(true);
    setRewards((current) => ({ xp: current.xp + 100, stars: current.stars + 3, coins: current.coins + 20, streak: current.streak }));
    setUnlocked((current) => Math.max(current, Math.min(level + 1, 7)));
    window.setTimeout(() => setConfetti(false), 1800);
  }

  function nextLevel() { if (level < 7) { setLevel((value) => value + 1); setFeedback(null); setHintIndex(-1); setLevelComplete(false); setAskOpen(false); setAskInput(""); setAskAnswer(""); } }
  function goToLevel(targetLevel: number) {
    if (targetLevel < 0 || targetLevel > unlocked || targetLevel >= LEVELS.length) return;
    setLevel(targetLevel);
    setFeedback(null);
    setHintIndex(-1);
    setLevelComplete(false);
    setAskOpen(false);
    setAskInput("");
    setAskAnswer("");
  }
  async function askAI() {
    const question = askInput.trim();
    if (!question || askLoading) return;
    setAskLoading(true);
    setAskAnswer("");
    try {
      const response = await fetch("/api/activities/ask-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ course: "CBSE", level: "Grade 9", subject: "Mathematics", activityTitle: LEVELS[level], activityPrompt: `Repeating Decimals Lab, level ${level + 1}`, explanation: feedback?.text || hints[0], question }),
      });
      const result = await response.json();
      setAskAnswer(response.ok ? result.answer : result.error || "Clarification is unavailable right now.");
    } catch (error) {
      setAskAnswer(error instanceof Error ? error.message : "Clarification is unavailable right now.");
    } finally {
      setAskLoading(false);
    }
  }
  const commonProps = { answer: respond };
  const screens = [<SpotPattern key="spot" {...commonProps} />, <MultiplierSelector key="multiply" {...commonProps} />, <AlgebraBuilder key="algebra" {...commonProps} />, <SolveLevel key="solve" {...commonProps} />, <ClassificationLevel key="classify" {...commonProps} />, <ErrorDetective key="error" {...commonProps} />, <ExplainRule key="explain" {...commonProps} />, <ChallengeMode key="challenge" {...commonProps} />];

  return (
    <section className="relative mx-auto max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl">
      <div className="bg-slate-950 p-5 sm:p-6"><div className="flex items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">Repeating Decimals Lab</p><h2 className="mt-1 text-xl font-black text-white">Level {level + 1}: {LEVELS[level]}</h2></div><Trophy className="h-9 w-9 text-amber-300" /></div><div className="mt-5"><ProgressTracker level={level} unlocked={unlocked} onSelect={goToLevel} /></div></div>
      <div className="border-b bg-slate-50 px-5 py-3"><RewardBar rewards={rewards} /></div>
      <div className="p-5 sm:p-8">
        <AnimatePresence mode="wait"><motion.div key={level} initial={{ opacity: 0, x: 35 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -35 }} transition={{ duration: 0.25 }}>{screens[level]}</motion.div></AnimatePresence>
        <div className="mt-6 flex flex-wrap items-start justify-between gap-3"><HintBox hints={hints} hintIndex={hintIndex} onHint={() => setHintIndex((value) => Math.min(value + 1, hints.length - 1))} /><button type="button" onClick={() => setAskOpen((value) => !value)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold text-violet-700 hover:bg-violet-50"><MessageCircleQuestion className="h-4 w-4" /> Ask AI</button></div>
        <AnimatePresence>{feedback && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`mt-4 flex gap-3 rounded-2xl border p-4 ${feedback.kind === "correct" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-rose-200 bg-rose-50 text-rose-900"}`}>{feedback.kind === "correct" ? <Check className="h-5 w-5 shrink-0" /> : <X className="h-5 w-5 shrink-0" />}<div><p className="font-bold">{feedback.kind === "correct" ? "Nice discovery!" : "Keep experimenting"}</p><p className="mt-1 text-sm">{feedback.text}</p></div></motion.div>}</AnimatePresence>
        {levelComplete && <motion.button initial={{ scale: 0.9 }} animate={{ scale: 1 }} onClick={nextLevel} className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 to-indigo-600 px-6 font-black text-white shadow-lg">{level === 7 ? "Concept mastered" : "Next level"}<ChevronRight className="h-5 w-5" /></motion.button>}
        {askOpen && <div className="mt-5 rounded-2xl border border-violet-200 bg-violet-50 p-4"><p className="text-sm font-bold text-violet-950">Ask about this level</p>{askAnswer && <div className="mt-3 whitespace-pre-wrap rounded-xl bg-white p-4 text-sm leading-6 text-slate-800">{askAnswer}</div>}<div className="mt-3 flex gap-2"><input value={askInput} onChange={(e) => setAskInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void askAI(); }} className="min-w-0 flex-1 rounded-xl border border-violet-200 bg-white px-4 py-2 text-sm outline-none focus:border-violet-500" placeholder="Why do we multiply by 100?" /><button onClick={() => void askAI()} disabled={!askInput.trim() || askLoading} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{askLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Ask</button></div></div>}
      </div>
      {confetti && <div className="pointer-events-none absolute inset-0 overflow-hidden">{CONFETTI.map((piece) => <motion.span key={piece.id} initial={{ y: -20, x: 0, rotate: 0 }} animate={{ y: 620, x: piece.id % 2 ? 35 : -35, rotate: 540 }} transition={{ duration: 1.5, delay: (piece.id % 7) * 0.04 }} className="absolute top-0 h-3 w-2 rounded-sm" style={{ left: piece.left, backgroundColor: piece.color }} />)}</div>}
    </section>
  );
}
