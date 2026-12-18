import { useMemo, useSyncExternalStore } from "react";
import { CalendarDays, Download, Flame, GraduationCap, Link2, Mail, Play, Timer, Zap } from "lucide-react";
import { useStore } from "../state/store";
import { scheduleToIcs, downloadIcs } from "../services/icsExport";
import { GUEST_SESSION, getSession, subscribeAuth } from "../services/auth";
import {
  scheduleMailtoUrl,
  sendScheduleMail,
} from "../engine/mailService";
import { formatTime } from "../engine/energy";
import { formatDisplay } from "../engine/dates";
import { cn } from "../lib/cn";
import type { Load } from "../services/schema";

const LOAD_STYLE: Record<Load, string> = {
  heavy:
    "border-rose-200 border-l-4 border-l-rose-500 bg-rose-50 dark:border-red-400/40 dark:border-l-0 dark:bg-red-500/10 dark:text-red-200",
  medium:
    "border-blue-200 border-l-4 border-l-blue-500 bg-blue-50 dark:border-blue-400/40 dark:border-l-0 dark:bg-blue-500/10 dark:text-blue-200",
  light:
    "border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50 dark:border-emerald-400/40 dark:border-l-0 dark:bg-emerald-500/10 dark:text-emerald-200",
};

const ENERGY_DOT: Record<string, string> = {
  peak: "bg-red-400",
  mid: "bg-blue-400",
  low: "bg-emerald-400",
};

const SLOT_LABEL: Record<string, string> = {
  peak: "Peak",
  mid: "Mid",
  low: "Low",
};

export function ScheduleView() {
  const topics = useStore((s) => s.topics);
  const blocks = useStore((s) => s.blocks);
  const toggleBlock = useStore((s) => s.toggleBlock);
  const missedSession = useStore((s) => s.missedSession);
  const openVideoDrawer = useStore((s) => s.openVideoDrawer);
  const openAssistant = useStore((s) => s.openAssistant);
  const openPomodoro = useStore((s) => s.openPomodoro);
  const setNotice = useStore((s) => s.setNotice);
  const session = useSyncExternalStore(subscribeAuth, getSession);

  const emailSchedule = async () => {
    const payload = { topics, blocks };
    if (session && session !== GUEST_SESSION) {
      const res = await sendScheduleMail(session, payload);
      setNotice(
        res.mode === "live"
          ? { kind: "ok", text: `Study schedule emailed to ${session}.` }
          : {
              kind: "ok",
              text: "Demo mail preview opened — add EmailJS keys in Settings for real delivery.",
            }
      );
      return;
    }
    // Guest / signed-out: one-click mailto fallback with the plan pre-filled.
    window.location.href = scheduleMailtoUrl("", payload);
    setNotice({
      kind: "ok",
      text: "Opening your mail app with the schedule pre-filled.",
    });
  };

  const topicById = useMemo(
    () => new Map(topics.map((t) => [t.id, t])),
    [topics]
  );

  const days = useMemo(() => {
    const map = new Map<string, typeof blocks>();
    for (const b of blocks) {
      if (b.status === "compressed") continue; // absorbed by Panic Mode
      const list = map.get(b.date) ?? [];
      list.push(b);
      map.set(b.date, list);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, dayBlocks]) => ({
        date,
        blocks: [...dayBlocks].sort((a, b) => a.slotIndex - b.slotIndex),
      }));
  }, [blocks]);

  if (topics.length === 0) {
    return (
      <div className="glass flex flex-col items-center gap-2 p-8 text-center">
        <CalendarDays className="text-slate-300 dark:text-white/20" size={28} />
        <p className="text-sm text-slate-500 dark:text-white/50">
          Your generated schedule will appear here once topics are added.
        </p>
      </div>
    );
  }

  if (days.length === 0) {
    return (
      <div className="glass p-6 text-center text-sm text-slate-500 dark:text-white/50">
        Schedule couldn't be generated — check for circular prerequisites.
      </div>
    );
  }

  return (
    <div className="glass-strong space-y-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
          Schedule
        </h2>
        <div className="flex items-center gap-3">
          {blocks.length > 0 && (
            <button
              onClick={() => {
                const ics = scheduleToIcs(blocks, topics);
                if (!ics) {
                  setNotice({ kind: "error", text: "No schedulable blocks to export." });
                  return;
                }
                downloadIcs(ics);
                setNotice({ kind: "ok", text: "Calendar file downloaded." });
              }}
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 dark:border-white/15 dark:bg-white/[0.05] dark:text-white/60 dark:shadow-none dark:hover:bg-white/10 dark:hover:text-white"
              title="Export schedule as .ics calendar file"
            >
              <Download size={12} />
              Export .ics
            </button>
          )}
          {blocks.length > 0 && (
            <button
              onClick={() => void emailSchedule()}
              className="flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 shadow-sm transition hover:bg-indigo-100 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200 dark:shadow-none dark:hover:bg-indigo-500/20"
              title={
                session && session !== GUEST_SESSION
                  ? `Email your upcoming plan to ${session}`
                  : "Email your plan via your mail app"
              }
            >
              <Mail size={12} />
              Email Schedule
            </button>
          )}
        <div className="flex items-center gap-3 text-[10px] uppercase tracking-wide text-slate-400 dark:text-white/35">
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-red-400" /> Peak focus
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-400" /> Mid
          </span>
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Low
          </span>
        </div>
        </div>
      </div>

      <div className="space-y-4">
        {days.map(({ date, blocks: dayBlocks }) => (
          <div key={date}>
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/40">
              {formatDisplay(date)}
            </div>
            <ul className="space-y-2">
              {dayBlocks.map((b) => {
                const topic = topicById.get(b.topicId);
                if (!topic) return null;
                const prereq = topic.prerequisiteId
                  ? topicById.get(topic.prerequisiteId)
                  : null;
                const done = b.status === "completed";
                const isPeak = b.energySlot === "peak";
                return (
                  <li
                    key={b.id}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all duration-300 hover:-translate-y-0.5",
                      LOAD_STYLE[topic.load],
                      isPeak &&
                        "shadow-[0_0_18px_-4px_rgba(239,68,68,0.45)] ring-1 ring-red-400/50",
                      done && "opacity-50"
                    )}
                  >
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        ENERGY_DOT[b.energySlot]
                      )}
                      title={SLOT_LABEL[b.energySlot]}
                    />
                    <span className="w-11 shrink-0 text-xs tabular-nums text-slate-500 dark:text-white/50">
                      {formatTime(b.startMin)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            "truncate text-sm font-medium",
                            done && "line-through"
                          )}
                        >
                          {topic.title}
                        </span>
                        {isPeak && (
                          <span className="flex shrink-0 items-center gap-1 rounded-full bg-red-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-red-700 dark:bg-red-500/20 dark:text-red-300">
                            <Flame size={9} />
                            Peak Focus
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-white/40">
                        <span>{topic.subject}</span>
                        <span>·</span>
                        <span>{topic.load}</span>
                        <span>·</span>
                        <span>{SLOT_LABEL[b.energySlot]} window</span>
                        {prereq && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 text-indigo-600 dark:text-indigo-300/70">
                              <Link2 size={10} />
                              after “{prereq.title}”
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        onClick={() => openVideoDrawer(topic.id)}
                        className="flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 transition hover:bg-red-100 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200/90 dark:hover:bg-red-500/25"
                        title="Watch lesson videos for this topic"
                      >
                        <Play size={11} />
                        Watch
                      </button>
                      <button
                        onClick={() => openPomodoro(b.id)}
                        className="flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-700 transition hover:bg-sky-100 dark:border-sky-400/30 dark:bg-sky-500/10 dark:text-sky-200/90 dark:hover:bg-sky-500/25"
                        title="Start focus timer"
                      >
                        <Timer size={11} />
                      </button>
                      <button
                        onClick={() => openAssistant(topic.id, "assistant")}
                        className="flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200/90 dark:hover:bg-indigo-500/25"
                        title="Open AI assistant for this topic"
                      >
                        <GraduationCap size={11} />
                        AI
                      </button>
                      <button
                        onClick={() => missedSession(b.id)}
                        className="flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700 transition hover:bg-amber-100 dark:border-amber-400/30 dark:bg-amber-500/10 dark:text-amber-200/90 dark:hover:bg-amber-500/25"
                        title="Missed this session? Re-route the schedule"
                      >
                        <Zap size={11} />
                        Panic
                      </button>
                      <button
                        onClick={() => toggleBlock(b.id)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-xs font-medium transition",
                          done
                            ? "border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-200"
                            : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:bg-white/5 dark:text-white/60 dark:hover:bg-white/10"
                        )}
                        aria-label={done ? "Mark as not done" : "Mark as done"}
                      >
                        {done ? "Done" : "Done?"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
