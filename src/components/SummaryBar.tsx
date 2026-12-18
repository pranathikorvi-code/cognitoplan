import { useMemo } from "react";
import {
  CalendarClock,
  CheckCircle2,
  Flame,
  TriangleAlert,
  X,
} from "lucide-react";
import { useStore } from "../state/store";
import { computeSummary } from "../engine/burnout";
import { cn } from "../lib/cn";

const LEVEL_STYLE: Record<string, { label: string; cls: string; dot: string }> = {
  low: { label: "Low", cls: "text-emerald-600 dark:text-emerald-300", dot: "bg-emerald-400" },
  moderate: { label: "Moderate", cls: "text-amber-600 dark:text-amber-300", dot: "bg-amber-400" },
  high: { label: "High", cls: "text-red-600 dark:text-red-300", dot: "bg-red-400" },
};

export function SummaryBar() {
  const topics = useStore((s) => s.topics);
  const blocks = useStore((s) => s.blocks);
  const settings = useStore((s) => s.settings);
  const notice = useStore((s) => s.notice);
  const dismissNotice = useStore((s) => s.dismissNotice);
  const storageWarning = useStore((s) => s.storageWarning);
  const dismissStorageWarning = useStore((s) => s.dismissStorageWarning);

  const metrics = useMemo(
    () => computeSummary(topics, blocks, settings),
    [topics, blocks, settings]
  );

  const level = LEVEL_STYLE[metrics.burnoutLevel];

  return (
    <div className="space-y-3">
      {notice && (
        <div
          className={cn(
            "glass flex items-center justify-between gap-3 px-4 py-2.5 text-sm",
            notice.kind === "error" && "border-red-300 text-red-700 dark:border-red-400/30 dark:text-red-200",
            notice.kind === "warn" && "border-amber-300 text-amber-700 dark:border-amber-400/30 dark:text-amber-200",
            notice.kind === "ok" && "border-emerald-300 text-emerald-700 dark:border-emerald-400/20 dark:text-emerald-200"
          )}
          role="status"
        >
          <span className="flex items-center gap-2">
            {notice.kind === "error" && <TriangleAlert size={16} />}
            {notice.text}
          </span>
          <button
            onClick={dismissNotice}
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      )}
      {storageWarning && (
        <div
          className="glass flex items-center justify-between gap-3 border-amber-300 px-4 py-2.5 text-sm text-amber-700 dark:border-amber-400/30 dark:text-amber-200"
          role="alert"
        >
          <span className="flex items-center gap-2">
            <TriangleAlert size={16} />
            Browser storage is full — your latest change may not persist. Clear
            old data or topics.
          </span>
          <button
            onClick={dismissStorageWarning}
            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/50 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Dismiss storage warning"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="glass flex items-center gap-3 px-4 py-3">
          <div className="rounded-xl bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
            <CalendarClock size={20} />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-white/50">
              Exam Countdown
            </div>
            <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {metrics.daysToExam === null
                ? "—"
                : metrics.daysToExam <= 0
                ? "Exam day"
                : `${metrics.daysToExam}d`}
            </div>
          </div>
        </div>

        <div className="glass flex items-center gap-3 px-4 py-3">
          <div className="rounded-xl bg-sky-50 p-2 text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-white/50">
              Tasks Balanced
            </div>
            <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              {metrics.tasksScheduled}
              <span className="text-slate-400 dark:text-white/40"> / {metrics.tasksTotal}</span>
            </div>
          </div>
        </div>

        <div className="glass flex items-center gap-3 px-4 py-3">
          <div
            className={cn(
              "rounded-xl p-2",
              metrics.burnoutLevel === "low" && "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300",
              metrics.burnoutLevel === "moderate" && "bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300",
              metrics.burnoutLevel === "high" && "bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300"
            )}
          >
            <Flame size={20} />
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-500 dark:text-white/50">
              Burnout Risk
            </div>
            <div className={cn("flex items-center gap-2 text-lg font-semibold", level.cls)}>
              <span className={cn("inline-block h-2 w-2 rounded-full", level.dot)} />
              {level.label}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
