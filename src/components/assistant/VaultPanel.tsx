import { useMemo, useState } from "react";
import { NotebookPen, Pencil, Search, Trash2 } from "lucide-react";
import { useStore } from "../../state/store";
import { UploadZone } from "./UploadZone";
import { cn } from "../../lib/cn";


const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-white/30 dark:focus:border-indigo-400/60";

export function VaultPanel() {
  const topics = useStore((s) => s.topics);
  const notes = useStore((s) => s.notes);
  const addNote = useStore((s) => s.addNote);
  const updateNote = useStore((s) => s.updateNote);
  const deleteNote = useStore((s) => s.deleteNote);
  const assistantTopicId = useStore((s) => s.assistantTopicId);

  const [query, setQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState(assistantTopicId ?? "");
  const [draftTopicId, setDraftTopicId] = useState(assistantTopicId ?? topics[0]?.id ?? "");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const topicTitle = useMemo(
    () => new Map(topics.map((t) => [t.id, `${t.subject} — ${t.title}`])),
    [topics]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => !topicFilter || n.topicId === topicFilter)
      .filter(
        (n) =>
          !q ||
          n.text.toLowerCase().includes(q) ||
          (topicTitle.get(n.topicId) ?? "").toLowerCase().includes(q)
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [notes, query, topicFilter, topicTitle]);

  const submit = () => {
    setError(null);
    if (!draftTopicId) {
      setError("Pick a topic for this note.");
      return;
    }
    const res = addNote(draftTopicId, draft);
    if (!res.ok) {
      setError(res.error ?? "Couldn't save note.");
      return;
    }
    setDraft("");
  };

  if (topics.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/50">
        Add topics to your syllabus first — the vault organizes notes per topic.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Search + filter */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-white/30"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes, formulas, takeaways…"
            className={cn(inputCls, "pl-8")}
            aria-label="Search notes"
          />
        </div>
        <select
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          className="w-36 rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-[#0B1120] dark:text-slate-200"
          aria-label="Filter by topic"
        >
          <option value="">All topics</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.subject} — {t.title}
            </option>
          ))}
        </select>
      </div>

      {/* New note */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
        <div className="mb-2 flex gap-2">
          <select
            value={draftTopicId}
            onChange={(e) => setDraftTopicId(e.target.value)}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-[#0B1120] dark:text-slate-200"
            aria-label="Note topic"
          >
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.subject} — {t.title}
              </option>
            ))}
          </select>
        </div>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Paste a formula, lecture takeaway, or video notes…"
          rows={3}
          maxLength={50_000}
          className={cn(inputCls, "resize-y")}
          aria-label="New note text"
        />
        {error && <p className="mt-1 text-xs text-red-600 dark:text-red-300">{error}</p>}
        <div className="mt-2">
          <UploadZone topicId={draftTopicId} compact />
        </div>
        <button
          onClick={submit}
          disabled={!draft.trim()}
          className="mt-2 flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-40 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
        >
          <NotebookPen size={13} />
          Save note
        </button>
      </div>

      {/* Notes list */}
      <div className="flex-1 space-y-2 overflow-y-auto">
        {filtered.length === 0 && (
          <p className="py-6 text-center text-xs text-slate-400 dark:text-white/35">
            {notes.length === 0
              ? "No notes yet — your vault is empty."
              : "No notes match your search."}
          </p>
        )}
        {filtered.map((n) => (
          <div
            key={n.id}
            className="rounded-xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-white/[0.03]"
          >
            {editingId === n.id ? (
              <div className="space-y-2">
                <textarea
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  rows={4}
                  className={cn(inputCls, "resize-y")}
                  aria-label="Edit note"
                />
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      updateNote(n.id, editText);
                      setEditingId(null);
                    }}
                    className="rounded-lg bg-indigo-500 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-600 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
                  >
                    Save
                  </button>
                  <button
                    onClick={() => setEditingId(null)}
                    className="rounded-lg border border-slate-300 px-3 py-1 text-xs text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:text-white/60 dark:hover:bg-white/10"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-medium text-indigo-600 dark:text-indigo-300/80">
                    {topicTitle.get(n.topicId) ?? "Unknown topic"}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => {
                        setEditingId(n.id);
                        setEditText(n.text);
                      }}
                      className="rounded-md p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/30 dark:hover:bg-white/10 dark:hover:text-white"
                      aria-label="Edit note"
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      onClick={() => deleteNote(n.id)}
                      className="rounded-md p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600 dark:text-white/30 dark:hover:bg-red-500/15 dark:hover:text-red-300"
                      aria-label="Delete note"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
                <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                  {n.text}
                </p>
                <p className="mt-1 text-[10px] text-slate-400 dark:text-white/25">
                  {new Date(n.createdAt).toLocaleDateString()} · {n.source}
                </p>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
