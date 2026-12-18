import { BookOpen, Trash2 } from "lucide-react";
import { useStore } from "../state/store";
import { formatDisplay } from "../engine/dates";
import { cn } from "../lib/cn";
import type { Load } from "../services/schema";

const LOAD_BADGE: Record<Load, string> = {
  heavy: "border-rose-200 bg-rose-100 text-rose-700 dark:border-red-400/30 dark:bg-red-500/15 dark:text-red-300",
  medium: "border-blue-200 bg-blue-100 text-blue-700 dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-300",
  light: "border-emerald-200 bg-emerald-100 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300",
};

export function TaskList() {
  const topics = useStore((s) => s.topics);
  const deleteTopic = useStore((s) => s.deleteTopic);

  if (topics.length === 0) {
    return (
      <div className="glass flex flex-col items-center gap-2 p-8 text-center">
        <BookOpen className="text-slate-300 dark:text-white/20" size={28} />
        <p className="text-sm text-slate-500 dark:text-white/50">
          No topics yet. Add your syllabus above or load the sample exam week.
        </p>
      </div>
    );
  }

  const byId = new Map(topics.map((t) => [t.id, t]));
  const sorted = [...topics].sort(
    (a, b) => a.examDate.localeCompare(b.examDate) || a.title.localeCompare(b.title)
  );

  return (
    <div className="glass divide-y divide-slate-100 dark:divide-white/5">
      <div className="px-4 py-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
          Syllabus · {topics.length} topics
        </h2>
      </div>
      <ul>
        {sorted.map((t) => {
          const prereq = t.prerequisiteId ? byId.get(t.prerequisiteId) : null;
          return (
            <li
              key={t.id}
              className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-slate-50 dark:hover:bg-white/[0.03]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {t.title}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                      LOAD_BADGE[t.load]
                    )}
                  >
                    {t.load}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-white/40">
                  <span>{t.subject}</span>
                  <span>·</span>
                  <span>Exam {formatDisplay(t.examDate)}</span>
                  {prereq && (
                    <>
                      <span>·</span>
                      <span className="text-indigo-600 dark:text-indigo-300/70">
                        after “{prereq.title}”
                      </span>
                    </>
                  )}
                </div>
              </div>
              <button
                onClick={() => deleteTopic(t.id)}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:text-white/30 dark:hover:bg-red-500/15 dark:hover:text-red-300"
                aria-label={`Delete ${t.title}`}
                title="Delete topic"
              >
                <Trash2 size={15} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
