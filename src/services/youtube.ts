/**
 * YouTube lesson recommender.
 *
 * Zero-key default: curated channel matches + view-sorted YouTube search
 * links. Optional YouTube Data API v3 key upgrades to live ranked results
 * with real subscriber counts, durations, and like-to-view ratios.
 * Any API failure silently falls back to curated mode.
 */
import type { Topic } from "./schema";
import { matchChannels, formatSubs, type CuratedChannel } from "./youtubeCurated";

export interface LessonCard {
  id: string;
  title: string;
  channelName: string;
  channelSubs: number | null;
  durationSec: number | null;
  /** e.g. "4.6% liked" — only populated from live API data, never fabricated. */
  ratingBadge: string | null;
  url: string;
  /** YouTube video id when known (API path or pinned link) — enables embed. */
  videoId: string | null;
  source: "curated" | "youtube_api" | "smart" | "pinned";
}

const SEARCH_SORT = "CAM%253D"; // YouTube "sort by view count" param
const SEARCH_RELEVANCE = "CAMSAhAB"; // YouTube relevance/rating sort

/** Strip stray punctuation/symbols and collapse whitespace for queries. */
function cleanPhrase(s: string): string {
  return s
    .replace(/[^\p{L}\p{N}\s'’-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Drop repeated words (case-insensitive) so "calculus" + "calculus" → "calculus". */
function dedupePhrase(s: string): string {
  const seen = new Set<string>();
  return s
    .split(" ")
    .filter((w) => {
      const k = w.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .join(" ");
}

/** Sanitized, deduplicated subject/topic pair for titles and queries. */
function topicPhrases(topic: Topic): {
  subject: string;
  title: string;
  combined: string;
} {
  const subject = cleanPhrase(topic.subject) || "General";
  const title = cleanPhrase(topic.title);
  return { subject, title, combined: dedupePhrase(`${subject} ${title}`) };
}

function searchUrl(query: string, sp = SEARCH_SORT): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(
    query
  )}&sp=${sp}`;
}

function curatedCards(topic: Topic): LessonCard[] {
  const { subject, title, combined } = topicPhrases(topic);
  const channels = matchChannels(`${title} ${subject}`);
  const queryBase = `${combined} lecture`;
  return channels.map((c: CuratedChannel, i) => ({
    id: `curated-${topic.id}-${i}`,
    title: `${title} — ${c.name}`,
    channelName: c.name,
    channelSubs: c.subs,
    durationSec: null,
    ratingBadge: "Curated",
    url: searchUrl(`${queryBase} ${c.name}`),
    videoId: null,
    source: "curated" as const,
  }));
}

/**
 * Guaranteed non-empty fallback for ANY topic (incl. custom ones with no
 * curated channel match): three smart, view/rating-sorted YouTube searches.
 */
export function smartCards(topic: Topic): LessonCard[] {
  const { title, combined } = topicPhrases(topic);
  const defs: { title: string; badge: string; query: string; sp: string }[] = [
    {
      title: `Most Viewed ${combined} Full Lesson`,
      badge: "Most viewed",
      query: `${combined} full explanation`,
      sp: SEARCH_SORT,
    },
    {
      title: `Top Rated ${title} Crash Course (10–20 min)`,
      badge: "Crash course",
      query: `${combined} crash course`,
      sp: SEARCH_RELEVANCE,
    },
    {
      title: `Best Channels & Examples on ${title}`,
      badge: "Tutorials",
      query: `${combined} tutorial examples`,
      sp: SEARCH_SORT,
    },
  ];
  return defs.map((d, i) => ({
    id: `smart-${topic.id}-${i}`,
    title: d.title,
    channelName: "YouTube search",
    channelSubs: null,
    durationSec: null,
    ratingBadge: d.badge,
    url: searchUrl(d.query, d.sp),
    videoId: null,
    source: "smart" as const,
  }));
}

/** Curated channel cards when they match; otherwise the 3 smart cards. */
function fallbackCards(topic: Topic): LessonCard[] {
  const curated = curatedCards(topic);
  return curated.length > 0 ? curated : smartCards(topic);
}

/** Extract an 11-char YouTube video id from any common URL form. */
export function extractYouTubeId(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  const patterns = [
    /(?:youtube\.com\/(?:watch\?[^#]*v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/,
    /^([\w-]{11})$/,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1];
  }
  return null;
}

// ─── Live YouTube Data API v3 path ──────────────────────────────────────────

const API_BASE = "https://www.googleapis.com/youtube/v3";

function parseDuration(iso: string | undefined): number | null {
  if (!iso) return null;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return null;
  return (
    (Number(m[1] ?? 0) * 3600) +
    (Number(m[2] ?? 0) * 60) +
    Number(m[3] ?? 0)
  );
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`YouTube API ${res.status}`);
  return res.json();
}

async function liveCards(topic: Topic, key: string): Promise<LessonCard[]> {
  const q = `${topicPhrases(topic).combined} lecture`;

  const search = await fetchJson(
    `${API_BASE}/search?part=snippet&type=video&order=viewCount` +
      `&maxResults=5&videoDuration=medium&safeSearch=strict` +
      `&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`
  );
  const items = search.items ?? [];
  if (items.length === 0) return [];

  const videoIds = items.map((v: any) => v.id.videoId).filter(Boolean);
  const channelIds = [...new Set(items.map((v: any) => v.snippet.channelId))];

  const [channelsRes, videosRes] = await Promise.all([
    fetchJson(
      `${API_BASE}/channels?part=statistics&id=${channelIds.join(",")}&key=${encodeURIComponent(key)}`
    ),
    fetchJson(
      `${API_BASE}/videos?part=statistics,contentDetails&id=${videoIds.join(",")}&key=${encodeURIComponent(key)}`
    ),
  ]);

  const subsByChannel = new Map<string, number>();
  for (const c of channelsRes.items ?? []) {
    subsByChannel.set(c.id, Number(c.statistics?.subscriberCount ?? 0));
  }
  const statsByVideo = new Map<string, any>();
  for (const v of videosRes.items ?? []) {
    statsByVideo.set(v.id, v);
  }

  const cards: LessonCard[] = items.map((v: any) => {
    const vid = v.id.videoId;
    const stats = statsByVideo.get(vid);
    const views = Number(stats?.statistics?.viewCount ?? 0);
    const likes = Number(stats?.statistics?.likeCount ?? 0);
    const ratio = views > 0 ? (likes / views) * 100 : null;
    return {
      id: `yt-${vid}`,
      title: v.snippet.title,
      channelName: v.snippet.channelTitle,
      channelSubs: subsByChannel.get(v.snippet.channelId) ?? null,
      durationSec: parseDuration(stats?.contentDetails?.duration),
      ratingBadge: ratio !== null ? `${ratio.toFixed(1)}% liked` : null,
      url: `https://www.youtube.com/watch?v=${vid}`,
      videoId: vid,
      source: "youtube_api" as const,
    };
  });

  // Re-sort by real view count desc (search order is approximate).
  cards.sort(
    (a, b) =>
      Number(statsByVideo.get(b.videoId!)?.statistics?.viewCount ?? 0) -
      Number(statsByVideo.get(a.videoId!)?.statistics?.viewCount ?? 0)
  );
  return cards.slice(0, 5);
}

// ─── Public API ─────────────────────────────────────────────────────────────

const CACHE_TTL = 60 * 60 * 1000; // 1h session cache
const cache = new Map<string, { at: number; cards: LessonCard[] }>();

export async function resolveLesson(
  topic: Topic,
  apiKey: string | null | undefined
): Promise<LessonCard[]> {
  const key = apiKey?.trim() || null;
  const cacheKey = `${key ?? "curated"}:${topic.id}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.cards;

  let cards: LessonCard[];
  if (key) {
    try {
      cards = await liveCards(topic, key);
      if (cards.length === 0) cards = fallbackCards(topic);
    } catch {
      // Quota, network, invalid key — graceful fallback, no user-facing error.
      cards = fallbackCards(topic);
    }
  } else {
    cards = fallbackCards(topic);
  }

  cache.set(cacheKey, { at: Date.now(), cards });
  return cards;
}

export function formatDuration(sec: number | null): string | null {
  if (sec === null) return null;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
}

export { formatSubs };
