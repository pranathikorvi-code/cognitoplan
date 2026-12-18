import { useMemo, useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { useStore } from "../state/store";
import { todayKey } from "../engine/dates";
import { cn } from "../lib/cn";
import type { Load } from "../services/schema";

const LOAD_META: { value: Load; label: string; active: string; hint: string }[] = [
  {
    value: "heavy",
    label: "Heavy",
    active:
      "border-rose-200 border-l-4 border-l-rose-500 bg-rose-50 text-rose-700 dark:border-red-400/50 dark:border-l-0 dark:bg-red-500/25 dark:text-red-200",
    hint: "Concept-dense",
  },
  {
    value: "medium",
    label: "Medium",
    active:
      "border-blue-200 border-l-4 border-l-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400/50 dark:border-l-0 dark:bg-blue-500/25 dark:text-blue-200",
    hint: "Standard work",
  },
  {
    value: "light",
    label: "Light",
    active:
      "border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-400/50 dark:border-l-0 dark:bg-emerald-500/25 dark:text-emerald-200",
    hint: "Review / cards",
  },
];

const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-white/30 dark:focus:border-indigo-400/60 dark:focus:bg-white/[0.06]";

export function TaskForm() {
  const topics = useStore((s) => s.topics);
  const addTopic = useStore((s) => s.addTopic);
  const loadSampleWeek = useStore((s) => s.loadSampleWeek);

  const [subject, setSubject] = useState("");
  const [title, setTitle] = useState("");
  const [examDate, setExamDate] = useState("");
  const [load, setLoad] = useState<Load>("medium");
  const [prerequisiteId, setPrerequisiteId] = useState("");
  const [error, setError] = useState<string | null>(null);

  // For a new topic any existing topic is a valid prerequisite — a cycle is
  // impossible because nothing depends on the not-yet-created node.
  const prereqOptions = useMemo(() => topics, [topics]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!examDate) {
      setError("Exam date is required.");
      return;
    }
    if (examDate < todayKey()) {
      setError("Exam date can't be in the past.");
      return;
    }
    const res = addTopic({
      title,
      subject,
      examDate,
      load,
      prerequisiteId: prerequisiteId || null,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setTitle("");
    setPrerequisiteId("");
  };

  return (
    <div className="glass space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
          Add Topic
        </h2>
        <button
          onClick={loadSampleWeek}
          className="flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
          title="Load 10 sample topics with relative dates"
        >
          <Sparkles size={13} />
          Load Sample Exam Week
        </button>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs text-slate-500 dark:text-white/50" htmlFor="tf-subject">
              Subject
            </label>
            <input
              id="tf-subject"
              className={inputCls}
              placeholder="e.g. Calculus"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              maxLength={100}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500 dark:text-white/50" htmlFor="tf-date">
              Exam Date
            </label>
            <input
              id="tf-date"
              type="date"
              className={inputCls}
              min={todayKey()}
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-500 dark:text-white/50" htmlFor="tf-title">
            Topic
          </label>
          <input
            id="tf-title"
            className={inputCls}
            placeholder="e.g. Integration by Parts"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={200}
          />
        </div>

        <div>
          <span className="mb-1 block text-xs text-slate-500 dark:text-white/50">
            Cognitive Load
          </span>
          <div className="grid grid-cols-3 gap-2">
            {LOAD_META.map((m) => (
              <button
                key={m.value}
                type="button"
                onClick={() => setLoad(m.value)}
                title={m.hint}
                className={cn(
                  "rounded-xl border px-2 py-2 text-xs font-medium transition",
                  load === m.value
                    ? m.active
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/50 dark:hover:bg-white/[0.06]"
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-slate-500 dark:text-white/50" htmlFor="tf-prereq">
            Prerequisite <span className="text-slate-400 dark:text-white/30">(optional)</span>
          </label>
          <select
            id="tf-prereq"
            className={inputCls}
            value={prerequisiteId}
            onChange={(e) => setPrerequisiteId(e.target.value)}
          >
            <option value="">None</option>
            {prereqOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.subject} — {t.title}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-slate-400 dark:text-white/30">
            Must be studied before this topic. Circular dependencies are
            blocked automatically.
          </p>
        </div>

        {error && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200">
            {error}
          </p>
        )}

        <button
          type="submit"
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-600 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
        >
          <Plus size={16} />
          Add to Syllabus
        </button>
      </form>
    </div>
  );
}
