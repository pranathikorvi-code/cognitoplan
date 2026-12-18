import { useEffect, useRef, useState } from "react";
import { Flag, Pause, Play, RotateCcw, X } from "lucide-react";
import { useStore } from "../../state/store";
import { cn } from "../../lib/cn";

const DURATIONS = [15, 25, 45, 60];

export function PomodoroModal() {
  const blockId = useStore((s) => s.pomodoroBlockId);
  const topics = useStore((s) => s.topics);
  const blocks = useStore((s) => s.blocks);
  const toggleBlock = useStore((s) => s.toggleBlock);
  const close = useStore((s) => s.closePomodoro);

  const block = blocks.find((b) => b.id === blockId) ?? null;
  const topic = block ? topics.find((t) => t.id === block.topicId) ?? null : null;
  const alreadyDone = block?.status === "completed";

  const [minutes, setMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Reset timer state whenever a different block is opened.
  useEffect(() => {
    setMinutes(25);
    setSecondsLeft(25 * 60);
    setRunning(false);
    setDone(false);
  }, [blockId]);

  useEffect(() => {
    if (!running) return;
    intervalRef.current = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          setDone(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running]);

  if (!blockId) return null;

  const total = minutes * 60;
  const progress = total > 0 ? 1 - secondsLeft / total : 0;
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");

  const pickDuration = (m: number) => {
    setMinutes(m);
    setSecondsLeft(m * 60);
    setRunning(false);
    setDone(false);
  };

  const finish = () => {
    if (block && !alreadyDone) toggleBlock(block.id);
    close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={close}
        aria-hidden
      />
      <div
        role="dialog"
        aria-label="Focus timer"
        className="glass-strong relative w-full max-w-xs p-6 text-center"
      >
        <button
          onClick={close}
          className="absolute right-3 top-3 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white"
          aria-label="Close timer"
        >
          <X size={16} />
        </button>

        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
          Focus Timer
        </h2>
        <p className="mt-1 truncate text-sm font-medium text-slate-900 dark:text-white">
          {topic ? topic.title : "Study block"}
        </p>

        {/* Progress ring */}
        <div className="relative mx-auto mt-5 h-36 w-36">
          <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
            <circle
              cx="60" cy="60" r="52"
              fill="none" stroke="currentColor" strokeWidth="8"
              className="text-slate-200 dark:text-white/10"
            />
            <circle
              cx="60" cy="60" r="52"
              fill="none"
              stroke={done ? "#34d399" : "#818cf8"}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={`${2 * Math.PI * 52}`}
              strokeDashoffset={`${2 * Math.PI * 52 * (1 - progress)}`}
              className="transition-[stroke-dashoffset] duration-1000 ease-linear"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-3xl font-bold tabular-nums text-slate-900 dark:text-white">
              {mm}:{ss}
            </span>
            {done && (
              <span className="mt-1 text-[10px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-300">
                Time's up
              </span>
            )}
          </div>
        </div>

        {/* Duration picker */}
        <div className="mt-4 flex justify-center gap-1.5">
          {DURATIONS.map((d) => (
            <button
              key={d}
              onClick={() => pickDuration(d)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-xs font-medium transition",
                minutes === d && !running
                  ? "bg-indigo-500 text-white dark:bg-indigo-500/80"
                  : "border border-slate-300 bg-white text-slate-500 hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.04] dark:text-white/50 dark:hover:bg-white/[0.08]"
              )}
            >
              {d}m
            </button>
          ))}
        </div>

        {/* Controls */}
        <div className="mt-5 flex items-center justify-center gap-2">
          <button
            onClick={() => setRunning((r) => !r)}
            disabled={done}
            className="flex items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-600 dark:bg-indigo-500/80 dark:hover:bg-indigo-500 disabled:opacity-40"
          >
            {running ? <Pause size={15} /> : <Play size={15} />}
            {running ? "Pause" : secondsLeft < total ? "Resume" : "Start"}
          </button>
          <button
            onClick={() => {
              setSecondsLeft(minutes * 60);
              setRunning(false);
              setDone(false);
            }}
            className="flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-600 transition hover:bg-slate-50 dark:border-white/15 dark:text-white/60 dark:hover:bg-white/10"
          >
            <RotateCcw size={13} />
            Reset
          </button>
        </div>

        <button
          onClick={finish}
          disabled={alreadyDone}
          className={cn(
            "mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
            alreadyDone
              ? "cursor-default border border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              : "bg-emerald-500 text-white hover:bg-emerald-600 dark:bg-emerald-500/80 dark:hover:bg-emerald-500"
          )}
        >
          <Flag size={14} />
          {alreadyDone ? "Already completed" : "Finish & Mark Complete"}
        </button>
        {!alreadyDone && (
          <p className="mt-2 text-[10px] text-slate-400 dark:text-white/30">
            Finishing marks this block done and updates your Burnout Risk.
          </p>
        )}
      </div>
    </div>
  );
}
