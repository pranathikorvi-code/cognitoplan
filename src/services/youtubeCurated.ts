/**
 * Curated high-subscriber educational YouTube channels.
 * Subscriber counts are public approximations — displayed as badges.
 * No fabricated ratings: curated cards show channel/subscriber provenance
 * and link to view-sorted YouTube search results.
 */

export interface CuratedChannel {
  name: string;
  subs: number; // approximate subscriber count
  keywords: string[]; // matched against topic title + subject (lowercase)
}

export const CURATED_CHANNELS: CuratedChannel[] = [
  {
    name: "3Blue1Brown",
    subs: 6_400_000,
    keywords: [
      "calculus", "derivative", "integral", "differential", "equation",
      "math", "physics", "linear algebra", "essence",
    ],
  },
  {
    name: "Khan Academy",
    subs: 8_200_000,
    keywords: [
      "calculus", "chemistry", "organic", "biology", "physics", "math",
      "history", "economics", "statistics", "nomenclature", "reaction",
    ],
  },
  {
    name: "The Organic Chemistry Tutor",
    subs: 2_100_000,
    keywords: [
      "organic", "chemistry", "nomenclature", "functional group",
      "reaction", "mechanism", "spectroscopy", "o-chem",
    ],
  },
  {
    name: "Abdul Bari",
    subs: 900_000,
    keywords: [
      "calculus", "integral", "derivative", "differential", "engineering",
      "math",
    ],
  },
  {
    name: "Neso Academy",
    subs: 2_300_000,
    keywords: [
      "engineering", "network", "signals", "control system", "analog",
      "digital", "probability", "physics",
    ],
  },
  {
    name: "MIT OpenCourseWare",
    subs: 1_100_000,
    keywords: [
      "university", "lecture", "calculus", "physics", "engineering",
      "computer", "advanced", "graduate",
    ],
  },
  {
    name: "CrashCourse",
    subs: 13_500_000,
    keywords: [
      "history", "cold war", "decolonization", "essay", "social",
      "political", "world",
    ],
  },
  {
    name: "Professor Dave Explains",
    subs: 1_800_000,
    keywords: [
      "organic", "chemistry", "biology", "anatomy", "physiology",
      "premed",
    ],
  },
];

/** Score channels against a topic; returns best matches, best first. */
export function matchChannels(
  topicText: string,
  limit = 3
): CuratedChannel[] {
  const haystack = topicText.toLowerCase();
  return CURATED_CHANNELS.map((c) => {
    const score = c.keywords.reduce(
      (n, kw) => n + (haystack.includes(kw) ? (kw.includes(" ") ? 2 : 1) : 0),
      0
    );
    return { channel: c, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.channel.subs - a.channel.subs)
    .slice(0, limit)
    .map((x) => x.channel);
}

export function formatSubs(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}
