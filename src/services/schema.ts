/**
 * Persisted data schema — single source of truth (see DATA_SCHEMA.md).
 * Domain types + zod runtime validation + versioned envelope.
 */
import { z } from "zod";

// ─── Primitives ─────────────────────────────────────────────────────────────

/** Local calendar date, "YYYY-MM-DD". NEVER a Date, NEVER an ISO timestamp. */
export type LocalDate = string;

const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine((s) => {
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(y, m - 1, d); // local-time construction — no UTC shift
    return (
      dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
    );
  }, "not a real calendar date");

const uuidSchema = z.string().uuid();
const isoInstantSchema = z.string().datetime();

// ─── Domain enums ───────────────────────────────────────────────────────────

export const LOADS = ["heavy", "medium", "light"] as const;
export type Load = (typeof LOADS)[number];

export const ENERGY_SLOTS = ["peak", "mid", "low"] as const;
export type EnergySlot = (typeof ENERGY_SLOTS)[number];

export const PEAK_ENERGIES = ["morning", "afternoon", "night"] as const;
export type PeakEnergy = (typeof PEAK_ENERGIES)[number];

export const BLOCK_STATUSES = [
  "scheduled",
  "completed",
  "missed",
  "compressed",
] as const;
export type BlockStatus = (typeof BLOCK_STATUSES)[number];

export const AI_PROVIDERS = ["local", "gemini", "groq"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const BURNOUT_LEVELS = ["low", "moderate", "high"] as const;
export type BurnoutLevel = (typeof BURNOUT_LEVELS)[number];

// ─── Core entities ──────────────────────────────────────────────────────────

export interface Topic {
  id: string;
  title: string;
  subject: string;
  examDate: LocalDate;
  load: Load;
  prerequisiteId: string | null; // → Topic.id
  createdAt: string; // ISO instant
}

export interface StudyBlock {
  id: string;
  topicId: string; // → Topic.id
  date: LocalDate;
  slotIndex: number;
  /** Minutes since local midnight when the block starts (v2+). */
  startMin: number;
  energySlot: EnergySlot;
  status: BlockStatus;
  kind: "core" | "review";
  absorbedFromBlockId: string | null;
  completedAt: string | null; // ISO instant
}

export interface VideoRecommendation {
  id: string;
  topicId: string;
  title: string;
  channelName: string;
  channelSubs: number | null;
  durationSec: number | null;
  ratingBadge: string | null;
  url: string;
  source: "curated" | "youtube_api" | "search_fallback";
  fetchedAt: string;
}

export interface StudyNote {
  id: string;
  topicId: string;
  text: string;
  source: "typed" | "video" | "ai" | "file";
  createdAt: string;
}

export interface Flashcard {
  id: string;
  topicId: string;
  front: string;
  back: string;
  reviewedAt: string | null;
}

export interface ReRouteBanner {
  missedBlockId: string;
  missedTopicId: string;
  message: string;
  movedTopicIds: string[];
  compressedBlockId: string | null;
  createdAt: string;
}

export interface BurnoutMetrics {
  level: BurnoutLevel;
  heavyBlocksToday: number;
  heavyCapPerDay: number;
  overflowDays: number;
  avgBlocksPerDay: number;
  daysToExam: number;
  tasksScheduled: number;
  tasksTotal: number;
}

export interface AiSettings {
  peakEnergy: PeakEnergy;
  heavyCapPerDay: number; // 1..3
  earliestStartHour: number; // 0..23
  latestEndHour: number; // 1..24
  aiProvider: AiProvider;
  youtubeApiKey: string | null;
  llmApiKey: string | null;
}

export interface UndoSnapshot {
  blocks: StudyBlock[];
  banner: ReRouteBanner | null;
  action: "panic_reroute" | "review_insert" | "block_toggle";
  takenAt: string;
}

export interface PersistedState {
  topics: Topic[];
  blocks: StudyBlock[];
  recommendations: VideoRecommendation[];
  notes: StudyNote[];
  flashcards: Flashcard[];
  banner: ReRouteBanner | null;
  undoStack: UndoSnapshot[];
  settings: AiSettings;
}

// ─── Zod schemas ────────────────────────────────────────────────────────────

export const topicSchema = z.object({
  id: uuidSchema,
  title: z.string().min(1).max(200),
  subject: z.string().min(1).max(100),
  examDate: localDateSchema,
  load: z.enum(LOADS),
  prerequisiteId: uuidSchema.nullable(),
  createdAt: isoInstantSchema,
});

export const studyBlockSchema = z.object({
  id: uuidSchema,
  topicId: uuidSchema,
  date: localDateSchema,
  slotIndex: z.number().int().min(0),
  startMin: z.number().int().min(0).max(24 * 60),
  energySlot: z.enum(ENERGY_SLOTS),
  status: z.enum(BLOCK_STATUSES),
  kind: z.enum(["core", "review"]),
  absorbedFromBlockId: uuidSchema.nullable(),
  completedAt: isoInstantSchema.nullable(),
});

export const videoRecommendationSchema = z.object({
  id: uuidSchema,
  topicId: uuidSchema,
  title: z.string().min(1).max(500),
  channelName: z.string().min(1).max(200),
  channelSubs: z.number().int().min(0).nullable(),
  durationSec: z.number().int().min(0).nullable(),
  ratingBadge: z.string().max(50).nullable(),
  url: z
    .string()
    .url()
    .refine((u) => u.startsWith("https://"), "https only"),
  source: z.enum(["curated", "youtube_api", "search_fallback"]),
  fetchedAt: isoInstantSchema,
});

export const studyNoteSchema = z.object({
  id: uuidSchema,
  topicId: uuidSchema,
  text: z.string().min(1).max(50_000),
  source: z.enum(["typed", "video", "ai", "file"]),
  createdAt: isoInstantSchema,
});

export const flashcardSchema = z.object({
  id: uuidSchema,
  topicId: uuidSchema,
  front: z.string().min(1).max(500),
  back: z.string().min(1).max(2000),
  reviewedAt: isoInstantSchema.nullable(),
});

export const reRouteBannerSchema = z.object({
  missedBlockId: uuidSchema,
  missedTopicId: uuidSchema,
  message: z.string().min(1).max(1000),
  movedTopicIds: z.array(uuidSchema),
  compressedBlockId: uuidSchema.nullable(),
  createdAt: isoInstantSchema,
});

export const undoSnapshotSchema = z.object({
  blocks: z.array(studyBlockSchema),
  banner: reRouteBannerSchema.nullable(),
  action: z.enum(["panic_reroute", "review_insert", "block_toggle"]),
  takenAt: isoInstantSchema,
});

export const aiSettingsSchema = z.object({
  peakEnergy: z.enum(PEAK_ENERGIES),
  heavyCapPerDay: z.number().int().min(1).max(3),
  earliestStartHour: z.number().int().min(0).max(23),
  latestEndHour: z.number().int().min(1).max(24),
  aiProvider: z.enum(AI_PROVIDERS),
  youtubeApiKey: z.string().max(200).nullable(),
  llmApiKey: z.string().max(200).nullable(),
});

export const persistedStateSchema = z.object({
  topics: z.array(topicSchema).max(500),
  blocks: z.array(studyBlockSchema).max(2000),
  recommendations: z.array(videoRecommendationSchema).max(2000),
  notes: z.array(studyNoteSchema).max(5000),
  flashcards: z.array(flashcardSchema).max(5000),
  banner: reRouteBannerSchema.nullable(),
  undoStack: z.array(undoSnapshotSchema).max(20),
  settings: aiSettingsSchema,
});

// ─── Versioning envelope ────────────────────────────────────────────────────

export const SCHEMA_VERSION = 2;
export const STORAGE_KEY = `cognitoplan_state_v${SCHEMA_VERSION}`;
export const CORRUPT_KEY_PREFIX = "cognitoplan_state_corrupt_";

export interface StorageEnvelope {
  version: number;
  savedAt: string;
  data: unknown;
}

export const storageEnvelopeSchema = z.object({
  version: z.number().int().min(0),
  savedAt: isoInstantSchema,
  data: z.unknown(),
});

// ─── Defaults ───────────────────────────────────────────────────────────────

export const DEFAULT_SETTINGS: AiSettings = {
  peakEnergy: "morning",
  heavyCapPerDay: 2,
  earliestStartHour: 8,
  latestEndHour: 22,
  aiProvider: "local",
  youtubeApiKey: null,
  llmApiKey: null,
};

export const DEFAULT_STATE: PersistedState = {
  topics: [],
  blocks: [],
  recommendations: [],
  notes: [],
  flashcards: [],
  banner: null,
  undoStack: [],
  settings: DEFAULT_SETTINGS,
};

// ─── Referential-integrity helpers ──────────────────────────────────────────

/** Heal dangling FK references after load or topic deletion. */
export function pruneDanglingRefs(state: PersistedState): PersistedState {
  const topicIds = new Set(state.topics.map((t) => t.id));
  return {
    ...state,
    topics: state.topics.map((t) => ({
      ...t,
      prerequisiteId:
        t.prerequisiteId && topicIds.has(t.prerequisiteId)
          ? t.prerequisiteId
          : null,
    })),
    blocks: state.blocks.filter((b) => topicIds.has(b.topicId)),
    recommendations: state.recommendations.filter((r) =>
      topicIds.has(r.topicId)
    ),
    notes: state.notes.filter((n) => topicIds.has(n.topicId)),
    flashcards: state.flashcards.filter((f) => topicIds.has(f.topicId)),
    banner:
      state.banner && topicIds.has(state.banner.missedTopicId)
        ? state.banner
        : null,
  };
}
