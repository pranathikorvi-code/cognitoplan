import { useMemo, useRef, useState } from "react";
import {
  CalendarClock,
  Layers,
  Loader2,
  MessageSquare,
  Play,
  Send,
  Sparkles,
} from "lucide-react";
import { useStore } from "../../state/store";
import { UploadZone } from "./UploadZone";
import { summarize, makeFlashcards } from "../../services/summarizer";
import { answerQuestion, type Citation } from "../../services/qa";
import { generateText } from "../../services/ai";
import { ancestorsOf } from "../../engine/dag";
import { formatDisplay } from "../../engine/dates";
import { cn } from "../../lib/cn";

const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-white/30 dark:focus:border-indigo-400/60";

interface ChatMsg {
  role: "user" | "ai";
  text: string;
  citations?: Citation[];
  engine?: "local" | "llm";
}

export function AssistantPanel() {
  const topics = useStore((s) => s.topics);
  const notes = useStore((s) => s.notes);
  const flashcards = useStore((s) => s.flashcards);
  const settings = useStore((s) => s.settings);
  const addFlashcards = useStore((s) => s.addFlashcards);
  const addNote = useStore((s) => s.addNote);
  const scheduleReview = useStore((s) => s.scheduleReview);
  const openVideoDrawer = useStore((s) => s.openVideoDrawer);
  const assistantTopicId = useStore((s) => s.assistantTopicId);

  const [topicId, setTopicId] = useState(
    assistantTopicId ?? topics[0]?.id ?? ""
  );
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const [bullets, setBullets] = useState<string[] | null>(null);
  const [deckInfo, setDeckInfo] = useState<{ count: number } | null>(null);
  const [brief, setBrief] = useState<string[] | null>(null);
  const [briefTopic, setBriefTopic] = useState("");
  const [starter, setStarter] = useState<{
    title: string;
    subject: string;
    examDate: string;
  } | null>(null);

  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [question, setQuestion] = useState("");
  const chatEndRef = useRef<HTMLDivElement>(null);

  const topic = topics.find((t) => t.id === topicId) ?? null;
  const topicNotes = useMemo(
    () => notes.filter((n) => n.topicId === topicId),
    [notes, topicId]
  );
  const topicCards = useMemo(
    () => flashcards.filter((f) => f.topicId === topicId),
    [flashcards, topicId]
  );

  const aiReady =
    settings.aiProvider !== "local" && !!settings.llmApiKey?.trim();

  // ── Summarize & flashcards ──────────────────────────────────────────────
  const runSummarize = async () => {
    const text = pasted.trim() || topicNotes.map((n) => n.text).join("\n\n");
    if (!text) return;
    if (!topicId) return;
    setBusy("summarize");
    setBullets(null);
    setDeckInfo(null);
    try {
      let result: string[] | null = null;
      if (aiReady) {
        const llm = await generateText(
          `Summarize the following study notes into exactly 5 crisp bullet points. No preamble.\n\n${text.slice(0, 12000)}`,
          settings
        );
        if (llm) result = llm.split("\n").map((l) => l.replace(/^[-*•]\s*/, "").trim()).filter(Boolean).slice(0, 6);
      }
      setBullets(result ?? summarize(text, 5));

      const cards = makeFlashcards(text, 3);
      if (cards.length > 0) {
        addFlashcards(topicId, cards);
        setDeckInfo({ count: cards.length });
      }
    } finally {
      setBusy(null);
    }
  };

  // ── Missed-lesson crash brief ───────────────────────────────────────────
  const runCrashBrief = async () => {
    if (!topic) return;
    setBusy("brief");
    setBrief(null);
    setStarter(null);
    try {
      // Gather notes for this topic AND its prerequisite chain — what the
      // student must know before the dependent material.
      const chain = ancestorsOf(topics, topic.id);
      const chainIds = new Set([topic.id, ...chain]);
      const corpus = notes
        .filter((n) => chainIds.has(n.topicId))
        .map((n) => n.text)
        .join("\n\n");

      const titleLine = `Topic: ${topic.title} (${topic.subject}) — exam ${formatDisplay(topic.examDate)}. Must-know foundations including prerequisites:`;

      // No saved notes yet — never dead-end.
      if (!corpus) {
        if (aiReady) {
          // LLM path: real study sheet for subject+topic, saved to vault
          // plus 3 flashcards derived from it.
          const llm = await generateText(
            `Create a concise exam study sheet for "${topic.title}" (${topic.subject}), exam on ${formatDisplay(topic.examDate)}. Cover the must-know foundations a student needs before dependent material. Bullets only, max 6.`,
            settings
          );
          if (llm) {
            const sheet = llm
              .split("\n")
              .map((l) => l.replace(/^[-*•]\d+[.)]?\s*/, "").trim())
              .filter(Boolean)
              .slice(0, 6);
            addNote(
              topic.id,
              `# Crash brief — ${topic.title}\n\n${sheet.map((s) => `- ${s}`).join("\n")}`,
              "ai"
            );
            const cards = makeFlashcards(sheet.join("\n"), 3);
            if (cards.length > 0) {
              addFlashcards(topic.id, cards);
              setDeckInfo({ count: cards.length });
            }
            setBrief(sheet);
            setBriefTopic(`${topic.title} (generated)`);
            return;
          }
        }
        // Offline fallback: structured starter checklist + action buttons.
        setStarter({
          title: topic.title,
          subject: topic.subject,
          examDate: formatDisplay(topic.examDate),
        });
        return;
      }

      let result: string[] | null = null;
      if (aiReady) {
        const llm = await generateText(
          `${titleLine}\n\nWrite a 2-minute crash brief: the 5 most exam-critical facts. Bullets only.\n\n${corpus.slice(0, 12000)}`,
          settings
        );
        if (llm)
          result = llm.split("\n").map((l) => l.replace(/^[-*•]\d+[.)]?\s*/, "").trim()).filter(Boolean).slice(0, 6);
      }
      if (!result) {
        result = summarize(`${titleLine}\n\n${corpus}`, 5);
      }
      setBrief(result);
      setBriefTopic(topic.title);
    } finally {
      setBusy(null);
    }
  };

  // ── Study chat ──────────────────────────────────────────────────────────
  const ask = async () => {
    const q = question.trim();
    if (!q) return;
    setQuestion("");
    setChat((c) => [...c, { role: "user", text: q }]);
    setBusy("chat");
    try {
      let reply: ChatMsg;
      if (aiReady) {
        const corpus = notes
          .map((n) => `[${topics.find((t) => t.id === n.topicId)?.title ?? "note"}] ${n.text}`)
          .join("\n\n")
          .slice(0, 12000);
        const exams = topics
          .map((t) => `${t.title} (${t.subject}) — exam ${t.examDate}`)
          .join("\n");
        const llm = await generateText(
          `You are a study assistant. Answer using ONLY the student's notes and exam schedule below. If the answer isn't in the notes, say so briefly.\n\nEXAMS:\n${exams}\n\nNOTES:\n${corpus || "(empty)"}\n\nQUESTION: ${q}`,
          settings
        );
        reply = llm
          ? { role: "ai", text: llm, engine: "llm" }
          : {
              role: "ai",
              ...answerQuestion(q, notes, topics),
              engine: "local",
            };
      } else {
        reply = {
          role: "ai",
          ...answerQuestion(q, notes, topics),
          engine: "local",
        };
      }
      setChat((c) => [...c, reply]);
      requestAnimationFrame(() =>
        chatEndRef.current?.scrollIntoView({ behavior: "smooth" })
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto pr-1">
      {/* Context selector */}
      <div className="flex items-center gap-2">
        <label className="text-xs text-slate-500 dark:text-white/50" htmlFor="asst-topic">
          Context
        </label>
        <select
          id="asst-topic"
          value={topicId}
          onChange={(e) => setTopicId(e.target.value)}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 outline-none dark:border-white/10 dark:bg-[#0B1120] dark:text-slate-200"
        >
          <option value="">— select topic —</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>
              {t.subject} — {t.title}
            </option>
          ))}
        </select>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
            aiReady
              ? "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"
              : "bg-slate-100 text-slate-500 dark:bg-white/[0.06] dark:text-white/40"
          )}
          title={aiReady ? "LLM key configured" : "Offline local AI"}
        >
          {aiReady ? settings.aiProvider : "Local AI"}
        </span>
      </div>

      {/* Summarize + flashcards */}
      <section className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
          <Sparkles size={13} className="text-indigo-500 dark:text-indigo-300" />
          Summarize & Make Flashcards
        </h3>
        <textarea
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
          placeholder={
            topicNotes.length > 0
              ? `Paste a transcript, or leave empty to use ${topicNotes.length} saved note(s) for this topic…`
              : "Paste a lecture transcript or notes here…"
          }
          rows={4}
          maxLength={50_000}
          className={cn(inputCls, "resize-y")}
        />
        {topicId && (
          <div className="mt-2">
            <UploadZone topicId={topicId} compact />
          </div>
        )}
        <button
          onClick={runSummarize}
          disabled={busy !== null || (!pasted.trim() && topicNotes.length === 0) || !topicId}
          className="mt-2 flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-40 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
        >
          {busy === "summarize" ? <Loader2 size={13} className="animate-spin" /> : <Layers size={13} />}
          Summarize & Make Flashcards
        </button>

        {bullets && (
          <div className="mt-3 rounded-lg bg-slate-100 p-3 dark:bg-black/20">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/40">
              Cheat sheet
            </div>
            <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
              {bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>
        )}
        {deckInfo && (
          <p className="mt-2 text-[11px] text-emerald-600 dark:text-emerald-300">
            ✓ {deckInfo.count} flashcards saved to the vault below — schedule a
            review from the Flashcards section.
          </p>
        )}
      </section>

      {/* Crash brief */}
      <section className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
          <CalendarClock size={13} className="text-amber-500 dark:text-amber-300" />
          Missed-Lesson Crash Brief
        </h3>
        <p className="mb-2 text-[11px] text-slate-500 dark:text-white/40">
          Summarizes what you must know — including prerequisite foundations —
          before the dependent material.
        </p>
        <button
          onClick={runCrashBrief}
          disabled={busy !== null || !topic}
          className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-600 disabled:opacity-40 dark:bg-amber-500/80 dark:text-amber-50 dark:hover:bg-amber-500"
        >
          {busy === "brief" ? <Loader2 size={13} className="animate-spin" /> : <CalendarClock size={13} />}
          Generate 2-min brief for “{topic?.title ?? "…"}”
        </button>
        {starter && topicId && (
          <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 dark:border-sky-400/20 dark:bg-sky-500/[0.06]">
            <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-sky-700 dark:text-sky-300">
              Starter checklist — {starter.title}
            </div>
            <ol className="mb-2 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-slate-700 dark:text-slate-200">
              <li>
                Watch the top YouTube lesson for {starter.subject} — {starter.title}.
              </li>
              <li>Upload your notes (.pdf/.txt/.md) or type takeaways into the vault.</li>
              <li>Come back and hit “Generate 2-min brief” — it will use your notes.</li>
              <li>Exam: {starter.examDate} — prioritize prerequisite foundations first.</li>
            </ol>
            <div className="flex flex-wrap gap-2">
              <UploadZone
                topicId={topicId}
                variant="button"
                label="Upload Notes (.pdf/.txt/.md)"
              />
              <button
                onClick={() => openVideoDrawer(topicId)}
                className="flex items-center gap-1.5 rounded-lg bg-red-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-600 dark:bg-red-500/80 dark:hover:bg-red-500"
              >
                <Play size={12} />
                Watch Top YouTube Lesson
              </button>
            </div>
          </div>
        )}
        {brief && (
          <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 dark:border-amber-400/20 dark:bg-amber-500/[0.06]">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
              Crash brief — {briefTopic}
            </div>
            <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-amber-900/80 dark:text-amber-50/90">
              {brief.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Flashcards vault */}
      {topicCards.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
            Flashcards · {topicCards.length}
          </h3>
          <ul className="max-h-48 space-y-2 overflow-y-auto">
            {topicCards.map((f) => (
              <li
                key={f.id}
                className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-white/10 dark:bg-black/20"
              >
                <div className="text-xs font-medium text-indigo-700 dark:text-indigo-200">{f.front}</div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-white/50">{f.back}</div>
                <button
                  onClick={() => scheduleReview(f.topicId)}
                  className="mt-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-300 dark:hover:bg-emerald-500/20"
                >
                  Schedule Light Review
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Study chat */}
      <section className="flex min-h-0 flex-1 flex-col rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-white/[0.03]">
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
          <MessageSquare size={13} className="text-sky-500 dark:text-sky-300" />
          Ask about your notes & exams
        </h3>
        <div className="flex-1 space-y-2 overflow-y-auto">
          {chat.length === 0 && (
            <p className="py-4 text-center text-[11px] text-slate-400 dark:text-white/30">
              e.g. "What do I need to review before Integration?" or
              "Summarize my Calculus notes"
            </p>
          )}
          {chat.map((m, i) => (
            <div
              key={i}
              className={cn(
                "rounded-xl px-3 py-2 text-xs leading-relaxed",
                m.role === "user"
                  ? "ml-6 bg-indigo-100 text-indigo-900 dark:bg-indigo-500/20 dark:text-indigo-100"
                  : "mr-6 bg-white text-slate-800 shadow-sm dark:bg-white/[0.05] dark:text-slate-200 dark:shadow-none"
              )}
            >
              <div className="whitespace-pre-wrap">{m.text}</div>
              {m.citations && m.citations.length > 0 && (
                <div className="mt-1.5 border-t border-slate-200 pt-1 text-[10px] text-slate-400 dark:border-white/10 dark:text-white/35">
                  Sources: {m.citations.map((c) => c.topicTitle).join(", ")}
                </div>
              )}
              {m.engine === "llm" && (
                <div className="mt-1 text-[9px] uppercase tracking-wide text-violet-500 dark:text-violet-300/60">
                  via {settings.aiProvider}
                </div>
              )}
            </div>
          ))}
          {busy === "chat" && (
            <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-white/40">
              <Loader2 size={13} className="animate-spin" /> Thinking…
            </div>
          )}
          <div ref={chatEndRef} />
        </div>
        <div className="mt-2 flex gap-2">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && ask()}
            placeholder="Ask a question…"
            className={cn(inputCls, "flex-1")}
            aria-label="Ask the study assistant"
          />
          <button
            onClick={ask}
            disabled={!question.trim() || busy !== null}
            className="rounded-xl bg-sky-500/80 px-3 text-white transition hover:bg-sky-500 disabled:opacity-40"
            aria-label="Send question"
          >
            <Send size={15} />
          </button>
        </div>
      </section>
    </div>
  );
}
