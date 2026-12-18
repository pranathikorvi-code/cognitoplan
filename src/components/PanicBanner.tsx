import { useEffect, useState } from "react";
import { ExternalLink, Play, Undo2, Users, X, Zap } from "lucide-react";
import { useStore } from "../state/store";
import { resolveLesson, formatDuration, formatSubs, type LessonCard } from "../services/youtube";

export function PanicBanner() {
  const banner = useStore((s) => s.banner);
  const topics = useStore((s) => s.topics);
  const apiKey = useStore((s) => s.settings.youtubeApiKey);
  const undoReroute = useStore((s) => s.undoReroute);
  const dismissBanner = useStore((s) => s.dismissBanner);
  const openVideoDrawer = useStore((s) => s.openVideoDrawer);

  const missedTopic = banner
    ? topics.find((t) => t.id === banner.missedTopicId) ?? null
    : null;
  const [topLesson, setTopLesson] = useState<LessonCard | null>(null);
  const [loading, setLoading] = useState(false);

  // Auto-load the #1 catch-up video for the missed topic.
  useEffect(() => {
    setTopLesson(null);
    if (!missedTopic) return;
    let cancelled = false;
    setLoading(true);
    resolveLesson(missedTopic, apiKey)
      .then((cards) => {
        if (!cancelled) setTopLesson(cards[0] ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [banner?.missedTopicId, missedTopic?.id, apiKey]);

  if (!banner) return null;

  const dur = formatDuration(topLesson?.durationSec ?? null);

  return (
    <div
      role="alert"
      className="glass space-y-3 border-amber-300 bg-amber-50 px-4 py-3 dark:border-amber-400/40 dark:bg-amber-500/[0.07]"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 rounded-lg bg-amber-100 p-1.5 text-amber-600 dark:bg-amber-500/20 dark:text-amber-300">
          <Zap size={16} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
            Panic Mode — schedule re-routed
          </div>
          <p className="mt-0.5 text-sm text-amber-900/80 dark:text-amber-100/90">{banner.message}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            onClick={undoReroute}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-600 dark:bg-amber-500/25 dark:text-amber-100 dark:hover:bg-amber-500/40"
          >
            <Undo2 size={13} />
            Undo Re-route
          </button>
          <button
            onClick={dismissBanner}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Dismiss banner"
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* #1 catch-up video for the missed topic */}
      {missedTopic && (
        <div className="ml-9 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-white/10 dark:bg-black/20">
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/40">
            Catch-up lesson
          </span>
          {loading ? (
            <span className="text-xs text-slate-400 dark:text-white/40">Finding top lesson…</span>
          ) : topLesson ? (
            <>
              <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                {topLesson.title}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-white/[0.06] dark:text-white/50">
                <Users size={9} />
                {topLesson.channelSubs !== null
                  ? `${formatSubs(topLesson.channelSubs)} subs`
                  : topLesson.channelName}
              </span>
              {dur && (
                <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-white/[0.06] dark:text-white/50">
                  {dur}
                </span>
              )}
              {topLesson.ratingBadge && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                  {topLesson.ratingBadge}
                </span>
              )}
              <button
                onClick={() => openVideoDrawer(missedTopic.id)}
                className="flex items-center gap-1 rounded-lg bg-red-500/80 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-red-500"
              >
                <Play size={10} />
                Watch
              </button>
              <a
                href={topLesson.url}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-lg p-1 text-slate-400 transition hover:text-slate-700 dark:text-white/40 dark:hover:text-white"
                aria-label="Open on YouTube"
                title="Open on YouTube"
              >
                <ExternalLink size={12} />
              </a>
            </>
          ) : (
            <span className="text-xs text-slate-400 dark:text-white/40">
              Lesson lookup unavailable — open Watch on any block for options.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
