import { useEffect, useMemo, useState } from "react";
import { ExternalLink, Pin, PinOff, Play, Users, X, Youtube } from "lucide-react";
import { useStore } from "../state/store";
import {
  extractYouTubeId,
  formatDuration,
  formatSubs,
  resolveLesson,
  type LessonCard,
} from "../services/youtube";
import { cn } from "../lib/cn";

type State =
  | { status: "loading" }
  | { status: "ready"; cards: LessonCard[] }
  | { status: "error" };

export function VideoDrawer() {
  const topicId = useStore((s) => s.videoDrawerTopicId);
  const topics = useStore((s) => s.topics);
  const settings = useStore((s) => s.settings);
  const recommendations = useStore((s) => s.recommendations);
  const pinVideo = useStore((s) => s.pinVideo);
  const unpinVideo = useStore((s) => s.unpinVideo);
  const close = useStore((s) => s.closeVideoDrawer);

  const topic = topics.find((t) => t.id === topicId) ?? null;
  const [state, setState] = useState<State>({ status: "loading" });
  const [pinDraft, setPinDraft] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

  // Student-pinned lesson for this topic (persisted via recommendations).
  const pinnedRec = useMemo(
    () =>
      topic
        ? recommendations.find(
            (r) => r.topicId === topic.id && r.source === "search_fallback"
          ) ?? null
        : null,
    [recommendations, topic]
  );

  const pinnedCard: LessonCard | null = useMemo(() => {
    if (!pinnedRec) return null;
    const videoId = extractYouTubeId(pinnedRec.url);
    return {
      id: `pinned-${pinnedRec.id}`,
      title: pinnedRec.title === "Pinned lesson" ? `Pinned: ${topic?.title ?? "lesson"}` : pinnedRec.title,
      channelName: pinnedRec.channelName,
      channelSubs: pinnedRec.channelSubs,
      durationSec: pinnedRec.durationSec,
      ratingBadge: "Pinned",
      url: pinnedRec.url,
      videoId,
      source: "pinned",
    };
  }, [pinnedRec, topic?.title]);

  useEffect(() => {
    if (!topic) return;
    let cancelled = false;
    setState({ status: "loading" });
    resolveLesson(topic, settings.youtubeApiKey)
      .then((cards) => {
        if (!cancelled) setState({ status: "ready", cards });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [topic?.id, settings.youtubeApiKey]);

  if (!topicId) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      onClick={close}
      role="presentation"
    >
      {/* Drawer panel — viewport-locked, can never overflow the right edge */}
      <aside
        role="dialog"
        aria-label="Video lessons"
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full max-w-[440px] flex-col overflow-y-auto overflow-x-hidden border-l border-slate-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-white/10 dark:bg-slate-900 dark:text-slate-100"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <Youtube size={18} />
              <span className="text-xs font-bold uppercase tracking-wide">
                Lesson Recommendations
              </span>
            </div>
            <h2 className="mt-1 truncate text-lg font-semibold text-slate-900 dark:text-white">
              {topic ? topic.title : "Topic removed"}
            </h2>
            {topic && (
              <p className="text-xs text-slate-500 dark:text-white/40">
                {topic.subject} · {topic.load} load
              </p>
            )}
          </div>
          <button
            onClick={close}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Close drawer"
          >
            <X size={18} />
          </button>
        </div>

        {!topic ? (
          <p className="text-sm text-slate-500 dark:text-white/50">
            This topic was deleted — recommendations are no longer available.
          </p>
        ) : state.status === "loading" ? (
          <div className="space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl border border-slate-200 bg-slate-100 dark:border-white/10 dark:bg-white/[0.03]"
              />
            ))}
            <p className="text-center text-xs text-slate-400 dark:text-white/30">
              Finding credible lessons…
            </p>
          </div>
        ) : state.status === "error" ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200">
            Couldn't load recommendations. Check your connection and try
            again.
          </div>
        ) : (() => {
          const readyCards = state.status === "ready" ? state.cards : [];
          const displayCards = pinnedCard
            ? [pinnedCard, ...readyCards]
            : readyCards;
          if (displayCards.length === 0) {
            return (
              <p className="text-sm text-slate-500 dark:text-white/50">
                Recommendations are still loading — try again in a moment.
              </p>
            );
          }
          return (
          <ul className="flex-1 space-y-3 overflow-y-auto">
            {displayCards.map((card, i) => {
              const dur = formatDuration(card.durationSec);
              return (
                <li
                  key={card.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 transition hover:border-slate-300 dark:border-white/10 dark:bg-white/[0.04] dark:hover:border-white/20"
                >
                  {i === 0 && card.videoId && (
                    <div className="mb-3 aspect-video overflow-hidden rounded-lg border border-slate-200 dark:border-white/10">
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${card.videoId}`}
                        title={card.title}
                        className="h-full w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-medium leading-snug text-slate-900 dark:text-slate-100">
                      {card.title}
                    </h3>
                    {i === 0 && (
                      <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-red-700 dark:bg-red-500/20 dark:text-red-300">
                        #1 Pick
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 px-2 py-0.5 text-slate-600 dark:bg-white/[0.06] dark:text-white/60">
                      <Users size={10} />
                      {card.channelSubs !== null
                        ? `${formatSubs(card.channelSubs)} subs`
                        : card.channelName}
                    </span>
                    {dur && (
                      <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-slate-600 dark:bg-white/[0.06] dark:text-white/60">
                        {dur}
                      </span>
                    )}
                    {card.ratingBadge && (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5",
                          card.source === "youtube_api"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                            : "bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300"
                        )}
                      >
                        {card.ratingBadge}
                      </span>
                    )}
                  </div>
                  <a
                    href={card.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-red-500/80 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500"
                  >
                    <Play size={11} />
                    Watch on YouTube
                    <ExternalLink size={10} className="opacity-60" />
                  </a>
                </li>
              );
            })}
          </ul>
          );
        })()}

        {/* Pin a YouTube link */}
        {topic && (
          <div className="mt-3 border-t border-slate-200 pt-3 dark:border-white/10">
            <label
              htmlFor="pin-video"
              className="mb-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-white/40"
            >
              <Pin size={10} />
              Pin a YouTube link
            </label>
            <div className="flex gap-2">
              <input
                id="pin-video"
                type="url"
                inputMode="url"
                placeholder="https://youtu.be/…"
                value={pinDraft}
                onChange={(e) => {
                  setPinDraft(e.target.value);
                  setPinError(null);
                }}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 placeholder-slate-400 outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-white/25"
              />
              <button
                onClick={() => {
                  if (!topic) return;
                  const res = pinVideo(topic.id, pinDraft);
                  if (!res.ok) {
                    setPinError(res.error ?? "Invalid link.");
                    return;
                  }
                  setPinDraft("");
                  setPinError(null);
                }}
                disabled={!pinDraft.trim()}
                className="shrink-0 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-40 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
              >
                Pin
              </button>
            </div>
            {pinError && (
              <p className="mt-1 text-[11px] text-red-600 dark:text-red-300">
                {pinError}
              </p>
            )}
            {pinnedRec && (
              <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-white/10 dark:bg-white/[0.04]">
                <span className="min-w-0 truncate text-[11px] text-slate-600 dark:text-white/50">
                  Pinned: {pinnedRec.url}
                </span>
                <button
                  onClick={() => topic && unpinVideo(topic.id)}
                  className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-slate-500 transition hover:bg-red-50 hover:text-red-600 dark:text-white/40 dark:hover:bg-red-500/15 dark:hover:text-red-300"
                >
                  <PinOff size={10} />
                  Remove
                </button>
              </div>
            )}
          </div>
        )}

        <p className="mt-3 border-t border-slate-200 pt-3 text-[10px] text-slate-400 dark:border-white/10 dark:text-white/30">
          {state.status === "ready" && state.cards[0]?.source === "youtube_api"
            ? "Live results via YouTube Data API"
            : "Curated educators · view-sorted YouTube search"}
        </p>
      </aside>
    </div>
  );
}
