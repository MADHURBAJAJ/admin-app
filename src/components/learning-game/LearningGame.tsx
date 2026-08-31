"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { BookOpen, Check, Coins, Lightbulb, Loader2, Lock, MessageCircleQuestion, RotateCcw, Send, Sparkles, Square, Star, Trophy, Volume2, X } from "lucide-react";
import ActivityRenderer from "./ActivityRenderer";
import VisualRenderer from "./VisualRenderer";
import type { GameProgress, LearningGameConfig } from "./types";
import { validateGameConfig, validateLevelAnswer } from "./validation";

const DEFAULT_PROGRESS: GameProgress = { unlocked: 0, xp: 0, stars: 0, coins: 0, streak: 0 };

function sound(correct: boolean) {
  try {
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = correct ? 640 : 205;
    gain.gain.value = 0.06;
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.2);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.2);
  } catch { /* optional enhancement */ }
}

export default function LearningGame({ config, initialLevel = 0 }: { config: LearningGameConfig; initialLevel?: number }) {
  const safeInitialLevel = Math.max(0, Math.min(initialLevel, config.levels.length - 1));
  const [levelIndex, setLevelIndex] = useState(safeInitialLevel);
  const [progress, setProgress] = useState<GameProgress>(DEFAULT_PROGRESS);
  const [selected, setSelected] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<"correct" | "wrong" | null>(null);
  const [hintIndex, setHintIndex] = useState(-1);
  const [showExplanation, setShowExplanation] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [askInput, setAskInput] = useState("");
  const [askLoading, setAskLoading] = useState(false);
  const [clarifications, setClarifications] = useState<Array<{ question: string; answer: string }>>([]);
  const [complete, setComplete] = useState(false);
  const [progressLoaded, setProgressLoaded] = useState(false);
  const level = useMemo(() => {
    validateGameConfig(config.levels);
    return config.levels[levelIndex];
  }, [config.levels, levelIndex]);

  useEffect(() => {
    const raw = window.localStorage.getItem(config.storageKey);
    if (!raw) {
      setProgress((current) => ({ ...current, unlocked: Math.max(current.unlocked, safeInitialLevel) }));
      setProgressLoaded(true);
      return;
    }
    try {
      const saved = JSON.parse(raw) as Partial<GameProgress>;
      setProgress({ ...DEFAULT_PROGRESS, ...saved, unlocked: Math.max(safeInitialLevel, Math.min(Number(saved.unlocked) || 0, config.levels.length - 1)) });
    } catch { /* ignore stale progress */ }
    setProgressLoaded(true);
  }, [config.levels.length, config.storageKey, safeInitialLevel]);
  useEffect(() => { if (progressLoaded) window.localStorage.setItem(config.storageKey, JSON.stringify(progress)); }, [config.storageKey, progress, progressLoaded]);
  useEffect(() => () => window.speechSynthesis?.cancel(), [levelIndex]);

  function resetLevelState() {
    setSelected([]); setFeedback(null); setHintIndex(-1); setShowExplanation(false); setSpeaking(false); setAskOpen(false); setAskInput(""); setClarifications([]); setComplete(false); window.speechSynthesis?.cancel();
  }
  function goToLevel(index: number) { if (index < 0 || index >= config.levels.length || index > progress.unlocked) return; setLevelIndex(index); resetLevelState(); }
  function choose(option: string) {
    if (feedback === "correct") return;
    setFeedback(null);
    if (level.type === "multi-choice") setSelected((values) => values.includes(option) ? values.filter((value) => value !== option) : [...values, option]);
    else { setSelected([option]); check([option]); }
  }
  function check(answer = selected) {
    if (!answer.length) return;
    const correct = validateLevelAnswer(level, answer);
    sound(correct); setFeedback(correct ? "correct" : "wrong");
    if (!correct) { setProgress((current) => ({ ...current, streak: 0 })); return; }
    const reward = config.rewards || { xp: 50, stars: 1, coins: 10 };
    setProgress((current) => ({ unlocked: Math.max(current.unlocked, Math.min(levelIndex + 1, config.levels.length - 1)), xp: current.xp + reward.xp, stars: current.stars + reward.stars, coins: current.coins + reward.coins, streak: current.streak + 1 }));
    window.setTimeout(() => { if (levelIndex === config.levels.length - 1) setComplete(true); else { setLevelIndex((index) => index + 1); resetLevelState(); } }, 1350);
  }
  function voiceover() {
    if (!("speechSynthesis" in window)) return;
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    const utterance = new SpeechSynthesisUtterance(`${level.prompt}. ${level.explanation}`); utterance.rate = 0.92; utterance.onend = () => setSpeaking(false); utterance.onerror = () => setSpeaking(false); setSpeaking(true); window.speechSynthesis.speak(utterance);
  }
  async function askAI() {
    const question = askInput.trim(); if (!question || askLoading) return; setAskLoading(true); setAskInput("");
    try { const response = await fetch("/api/activities/ask-ai", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...config.curriculum, activityTitle: level.title, activityPrompt: level.prompt, explanation: level.explanation, question }) }); const result = await response.json(); setClarifications((items) => [...items, { question, answer: response.ok ? result.answer : result.error || "Clarification is unavailable." }]); }
    catch (error) { setClarifications((items) => [...items, { question, answer: error instanceof Error ? error.message : "Clarification is unavailable." }]); }
    finally { setAskLoading(false); }
  }

  if (complete) return <section className="mx-auto max-w-3xl rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-cyan-50 p-8 text-center shadow-xl"><Trophy className="mx-auto h-14 w-14 text-amber-500"/><h2 className="mt-4 text-2xl font-black">{config.completionMessage}</h2><p className="mt-2 text-slate-600">{config.description}</p><button onClick={() => { setLevelIndex(0); resetLevelState(); }} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 font-bold text-white"><RotateCcw className="h-4 w-4"/> Play again</button></section>;

  return <section className="mx-auto max-w-4xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl"><header className="bg-slate-950 p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-[.2em] text-cyan-300">{config.curriculum.course} · {config.curriculum.level}</p><h2 className="mt-1 text-xl font-black text-white">{config.title}</h2></div><Sparkles className="h-9 w-9 text-amber-300"/></div><div className="mt-5 grid grid-cols-5 gap-2 sm:grid-cols-8">{config.levels.map((item,index)=>{const locked=index>progress.unlocked;return <button type="button" key={item.id} disabled={locked} onClick={()=>goToLevel(index)} aria-current={index===levelIndex?"step":undefined} title={locked?`${item.title} locked`:item.title} className={`grid min-h-11 place-items-center rounded-xl border text-xs font-black ${index===levelIndex?"border-cyan-300 bg-cyan-400 text-slate-950 ring-2 ring-cyan-100 ring-offset-2 ring-offset-slate-950":index<progress.unlocked?"border-emerald-400 bg-emerald-500 text-white":locked?"cursor-not-allowed border-white/10 bg-white/5 text-slate-500":"border-white/20 bg-white/10 text-white"}`}>{locked?<Lock className="h-3.5 w-3.5"/>:index<progress.unlocked?<Check className="h-4 w-4"/>:index+1}</button>})}</div></header><div className="flex flex-wrap gap-2 border-b bg-slate-50 px-5 py-3 text-xs font-bold"><span className="rounded-full bg-violet-100 px-3 py-1.5">XP {progress.xp}</span><span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1.5"><Star className="h-3.5 w-3.5 fill-current"/>{progress.stars}</span><span className="inline-flex items-center gap-1 rounded-full bg-yellow-100 px-3 py-1.5"><Coins className="h-3.5 w-3.5"/>{progress.coins}</span><span className="rounded-full bg-rose-100 px-3 py-1.5">Combo {progress.streak}×</span></div><main className="p-5 sm:p-8"><AnimatePresence mode="wait"><motion.div key={level.id} initial={{opacity:0,x:30}} animate={{opacity:1,x:0}} exit={{opacity:0,x:-30}}><p className="text-sm font-bold text-cyan-700">{level.title}</p><h3 className="mt-2 text-xl font-black leading-8 text-slate-950">{level.prompt}</h3>{level.instruction&&<p className="mt-2 text-xs text-slate-500">{level.instruction}</p>}<div className="mt-6"><ActivityRenderer level={level} selected={selected} locked={feedback==="correct"} onSelect={choose}/></div>{level.type==="multi-choice"&&<button onClick={()=>check()} disabled={!selected.length||feedback==="correct"} className="mt-4 min-h-11 rounded-xl bg-cyan-600 px-5 font-bold text-white disabled:opacity-40">Check answer</button>}</motion.div></AnimatePresence><div className="mt-5 flex flex-wrap gap-2"><button onClick={()=>setHintIndex(i=>Math.min(i+1,level.hints.length-1))} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-bold text-amber-700 hover:bg-amber-50"><Lightbulb className="h-4 w-4"/> Hint</button><button onClick={()=>setShowExplanation(v=>!v)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-bold text-indigo-700 hover:bg-indigo-50"><BookOpen className="h-4 w-4"/> Explain</button><button onClick={()=>setAskOpen(v=>!v)} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-bold text-violet-700 hover:bg-violet-50"><MessageCircleQuestion className="h-4 w-4"/> Ask AI</button></div>{hintIndex>=0&&<motion.div initial={{opacity:0}} animate={{opacity:1}} className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"><b>Hint: </b>{level.hints[hintIndex]}</motion.div>}{feedback&&<div className={`mt-4 flex gap-3 rounded-xl border p-4 ${feedback==="correct"?"border-emerald-200 bg-emerald-50 text-emerald-900":"border-rose-200 bg-rose-50 text-rose-900"}`}>{feedback==="correct"?<Check/>:<X/>}<div><b>{feedback==="correct"?"Correct! Moving on…":"Not quite—try again."}</b>{feedback==="correct"&&<p className="mt-1 text-sm">{level.explanation}</p>}</div></div>}{showExplanation&&<div className="mt-5 overflow-hidden rounded-2xl border border-indigo-200"><div className="grid sm:grid-cols-[220px_1fr]"><div className="flex min-h-48 items-center justify-center bg-gradient-to-br from-indigo-600 to-cyan-500 p-5 text-white"><VisualRenderer visual={level.visual}/></div><div className="p-5"><div className="flex justify-between gap-3"><div><p className="text-xs font-black uppercase tracking-wider text-indigo-600">Why?</p><p className="mt-2 text-sm leading-6">{level.explanation}</p></div><button onClick={voiceover} className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-bold text-indigo-700">{speaking?<Square className="h-3 w-3 fill-current"/>:<Volume2 className="h-4 w-4"/>}{speaking?"Stop":"Listen"}</button></div>{level.examples&&<div className="mt-4 flex flex-wrap gap-2">{level.examples.map(example=><span key={example} className="rounded-lg bg-slate-50 px-3 py-2 text-xs font-bold">{example}</span>)}</div>}</div></div></div>}{askOpen&&<div className="mt-5 rounded-2xl border border-violet-200 bg-violet-50 p-4">{clarifications.map((item,index)=><div key={`${item.question}-${index}`} className="mb-3 space-y-2 text-sm"><p className="ml-8 rounded-xl bg-violet-600 px-4 py-2 text-white">{item.question}</p><p className="mr-8 whitespace-pre-wrap rounded-xl bg-white px-4 py-3 leading-6">{item.answer}</p></div>)}<div className="flex gap-2"><input value={askInput} onChange={e=>setAskInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&void askAI()} className="min-w-0 flex-1 rounded-xl border px-4 py-2" placeholder="Ask about this activity…"/><button onClick={()=>void askAI()} disabled={askLoading||!askInput.trim()} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 font-bold text-white disabled:opacity-40">{askLoading?<Loader2 className="h-4 w-4 animate-spin"/>:<Send className="h-4 w-4"/>}Ask</button></div></div>}</main></section>;
}
