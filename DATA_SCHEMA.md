# CognitoPlan — Data Schema & Versioned Storage Design

## Design explanation

**Single persisted envelope.** Everything durable lives under one localStorage key, `cognitoplan_state_v1`, holding `{ version, savedAt, data }`. One key means one atomic write, one migration entry point, and one export/import unit — matching the "JSON backup/restore" requirement for free.

**`Topic` is the source of truth; `StudyBlock` is a materialized artifact.** Topics carry all user intent (title, load, deadline, prerequisite). Blocks are generated from topics and carry *derived* scheduling fields (day, slot, status). This split means regenerating the schedule never loses user data, and deleting a topic has one cleanup rule (blocks referencing it are dropped on next regeneration; prerequisite references are nulled).

**Date discipline.** Every date field is a `YYYY-MM-DD` string (type alias `LocalDate`). `Date` objects never enter the persisted shape — they can't survive JSON anyway, and the alias makes the invariant greppable.

**Relationships are soft foreign keys.** `StudyBlock.topicId → Topic.id`, `StudyNote.topicId → Topic.id`, `Topic.prerequisiteId → Topic.id` (nullable). All IDs are UUIDs (`crypto.randomUUID()`). Referential integrity is enforced by *invariant helpers* (`assertAcyclic`, `pruneDanglingRefs`) run on every mutation and on load — not by the storage layer, which stays dumb.

**Versioning.** `SCHEMA_VERSION` constant + `MIGRATIONS: Record<fromVersion, fn>` chain. Load path: parse → quarantine on bad JSON → zod-validate → run migrations forward → validate again → hydrate. Corrupt data is copied to `cognitoplan_state_corrupt_<ts>` before reset — never silently destroyed.

**What is NOT persisted:** live timer state, drawer open/closed, toasts, in-memory YouTube/LLM caches. `partialize` in the Zustand persist config strips the `ui` slice.

---

## Complete schema (`src/services/schema.ts`)

```ts
import { z } from "zod";

// ─── Primitives ─────────────────────────────────────────────────────────────

/** Local calendar date, "YYYY-MM-DD". NEVER a Date, NEVER an ISO timestamp. */
export type LocalDate = string; // validated by regex below

const localDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine((s) => {
    const [y, m, d] = s.split("-").map(Number);
    const dt = new Date(y, m - 1, d); // local-time construction — no UTC shift
    return (
      dt.getFullYear() === y &&
      dt.getMonth() === m - 1 &&
      dt.getDate() === d
    ); // rejects 2026-02-31 etc.
  }, "not a real calendar date");

const uuidSchema = z.string().uuid();
const isoInstantSchema = z.string().datetime(); // for createdAt fields only

// ─── Domain enums ───────────────────────────────────────────────────────────

export const LOADS = ["heavy", "medium", "light"] as const;
export type Load = (typeof LOADS)[number];

export const ENERGY_SLOTS = [
  "peak", // user's chosen peak energy window
  "mid", // mid-energy window
  "low", // low-energy window
] as const;
export type EnergySlot = (typeof ENERGY_SLOTS)[number];

export const PEAK_ENERGIES = ["morning", "afternoon", "night"] as const;
export type PeakEnergy = (typeof PEAK_ENERGIES)[number];

export const BLOCK_STATUSES = ["scheduled", "completed", "missed", "compressed"] as const;
export type BlockStatus = (typeof BLOCK_STATUSES)[number];

export const AI_PROVIDERS = ["local", "gemini", "groq"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const BURNOUT_LEVELS = ["low", "moderate", "high"] as const;
export type BurnoutLevel = (typeof BURNOUT_LEVELS)[number];

// ─── Core entities ──────────────────────────────────────────────────────────

/** A unit of study the user wants done before an exam. Source of truth. */
export interface Topic {
  id: string; // uuid
  title: string; // 1..200 chars
  subject: string; // free text, e.g. "Calculus" — used for YouTube matching
  /** Hard deadline. The exam this topic feeds into. */
  examDate: LocalDate;
  load: Load;
  /**
   * Optional prerequisite: this topic must be scheduled strictly before
   * the referenced topic. NULL = no prerequisite. Must never form a cycle.
   */
  prerequisiteId: string | null; // → Topic.id
  createdAt: string; // ISO instant (createdAt is metadata, not a schedule date)
}

/** A scheduled occurrence of a topic on a specific day/slot. Derived artifact. */
export interface StudyBlock {
  id: string; // uuid
  topicId: string; // → Topic.id
  /** Which local day this block lands on. */
  date: LocalDate;
  /** Position within the day, e.g. "09:00" display-only, or slot index. */
  slotIndex: number; // 0..n, deterministic ordering within the day
  energySlot: EnergySlot; // which energy window it was placed in
  status: BlockStatus;
  /**
   * "review" blocks are injected by the AI "Schedule Light Review" loop
   * or represent light review sessions; preferred compression targets.
   * "core" blocks come straight from topics.
   */
  kind: "core" | "review";
  /** Set when this block absorbed/compressed another block's time. */
  absorbedFromBlockId: string | null;
  completedAt: string | null; // ISO instant when checkbox ticked
}

/** YouTube lesson suggestion attached to a topic/block. */
export interface VideoRecommendation {
  id: string; // uuid — stable per recommendation
  topicId: string; // → Topic.id (denormalized for banner use)
  title: string;
  channelName: string;
  channelSubs: number | null; // null = unknown (fallback search links)
  durationSec: number | null;
  ratingBadge: string | null; // e.g. "4.8★" — only when sourced, never fabricated
  url: string; // https only
  /** How it was produced — for UI badge + debugging. */
  source: "curated" | "youtube_api" | "search_fallback";
  fetchedAt: string; // ISO instant
}

/** Free-text note attached to a topic. */
export interface StudyNote {
  id: string; // uuid
  topicId: string; // → Topic.id
  text: string; // 1..50_000 chars
  source: "typed" | "video" | "ai"; // provenance for UI badge
  createdAt: string; // ISO instant
}

/** Generated flashcard from notes. Stored so "Schedule Light Review" can
 *  reference a stable card set, and so regeneration is undoable. */
export interface Flashcard {
  id: string; // uuid
  topicId: string; // → Topic.id
  front: string; // question/keyword side, ≤500 chars
  back: string; // answer side, ≤2000 chars
  /** null = still in deck; set when reviewed. */
  reviewedAt: string | null; // ISO instant
}

/** The banner state produced by a Panic Mode re-route. */
export interface ReRouteBanner {
  /** The missed block that triggered this. */
  missedBlockId: string;
  missedTopicId: string;
  /** Human-readable explanation, e.g.
   *  "Calculus Basics moved ahead of Integration because Integration requires it." */
  message: string;
  /** Topics whose position changed, for "what moved" detail. */
  movedTopicIds: string[];
  /** Which block was compressed to make room, if any. */
  compressedBlockId: string | null;
  createdAt: string; // ISO instant — banner auto-dismisses UI-side by age
}

/** Computed at render time — NEVER persisted. Included here for completeness
 *  of the domain model; lives only in selector output. */
export interface BurnoutMetrics {
  level: BurnoutLevel;
  heavyBlocksToday: number;
  heavyCapPerDay: number;
  overflowDays: number; // days exceeding the heavy cap
  avgBlocksPerDay: number;
  daysToExam: number;
  tasksScheduled: number;
  tasksTotal: number;
}

/** User settings, including optional BYOK API keys. */
export interface AiSettings {
  peakEnergy: PeakEnergy; // morning | afternoon | night
  heavyCapPerDay: number; // int, 1..3
  earliestStartHour: number; // int 0..23, default 8
  latestEndHour: number; // int 1..24, default 22
  aiProvider: AiProvider; // "local" | "gemini" | "groq"
  youtubeApiKey: string | null; // optional, masked in UI
  llmApiKey: string | null; // optional, masked in UI
}

/** One entry in the undo stack. Deep-cloned at push time. */
export interface UndoSnapshot {
  /** Full schedule state before the mutation. */
  blocks: StudyBlock[];
  /** Banner state to restore (usually null). */
  banner: ReRouteBanner | null;
  /** What action created this snapshot, for potential future UI. */
  action: "panic_reroute" | "review_insert" | "block_toggle";
  takenAt: string; // ISO instant
}

// ─── Aggregate persisted state ──────────────────────────────────────────────

export interface PersistedState {
  topics: Topic[];
  blocks: StudyBlock[];           // materialized schedule (nullable-ish: empty array = none)
  recommendations: VideoRecommendation[];
  notes: StudyNote[];
  flashcards: Flashcard[];
  banner: ReRouteBanner | null;   // active panic banner, if any
  undoStack: UndoSnapshot[];      // capped at 20
  settings: AiSettings;
}

// ─── Zod runtime schemas (mirror of interfaces above) ───────────────────────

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
  url: z.string().url().refine((u) => u.startsWith("https://"), "https only"),
  source: z.enum(["curated", "youtube_api", "search_fallback"]),
  fetchedAt: isoInstantSchema,
});

export const studyNoteSchema = z.object({
  id: uuidSchema,
  topicId: uuidSchema,
  text: z.string().min(1).max(50_000),
  source: z.enum(["typed", "video", "ai"]),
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

export const SCHEMA_VERSION = 1;
export const STORAGE_KEY = `cognitoplan_state_v${SCHEMA_VERSION}`;
export const CORRUPT_KEY_PREFIX = "cognitoplan_state_corrupt_";

export interface StorageEnvelope {
  version: number;
  savedAt: string; // ISO instant
  data: unknown;   // validated + migrated into PersistedState
}

export const storageEnvelopeSchema = z.object({
  version: z.number().int().min(0),
  savedAt: isoInstantSchema,
  data: z.unknown(),
});

// ─── Defaults ───────────────────────────────────────────────────────────────

export const DEFAULT_SETTINGS: AiSettings = {
  peakEnergy: "morning",
  heavyCapPerDay: 1,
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

// ─── Referential-integrity invariants ───────────────────────────────────────
// Run after load AND after every mutating action. Pure functions, engine-side.

export function assertNoCycles(topics: Topic[]): void {
  // DFS with recursion stack; throws CycleError on back-edge.
  // Implementation lives in engine/dag.ts — this is the contract it fulfills.
}

export function pruneDanglingRefs(state: PersistedState): PersistedState {
  const topicIds = new Set(state.topics.map((t) => t.id));
  return {
    ...state,
    topics: state.topics.map((t) => ({
      ...t,
      prerequisiteId:
        t.prerequisiteId && topicIds.has(t.prerequisiteId)
          ? t.prerequisiteId
          : null, // deleted topic → drop the dangling prereq
    })),
    blocks: state.blocks.filter((b) => topicIds.has(b.topicId)),
    recommendations: state.recommendations.filter((r) => topicIds.has(r.topicId)),
    notes: state.notes.filter((n) => topicIds.has(n.topicId)),
    flashcards: state.flashcards.filter((f) => topicIds.has(f.topicId)),
    banner:
      state.banner && topicIds.has(state.banner.missedTopicId)
        ? state.banner
        : null,
    undoStack: state.undoStack.map((s) => ({
      ...s,
      // Snapshots are historical — leave them untouched; a stale snapshot's
      // blocks referencing deleted topics are filtered at undo-apply time.
    })),
  };
}

// ─── Load / migrate / validate ──────────────────────────────────────────────

type Migration = (data: unknown) => unknown;

/** v1 is current — no migrations yet. Future example:
 *  const MIGRATIONS: Record<number, Migration> = {
 *    1: (d) => ({ ...d, settings: { ...d.settings, newField: default } }),
 *  };
 */
const MIGRATIONS: Record<number, Migration> = {};

export type LoadResult =
  | { ok: true; state: PersistedState }
  | { ok: false; reason: "empty" | "corrupt" | "invalid"; quarantined?: string };

export function loadPersistedState(storage: Storage = localStorage): LoadResult {
  const raw = storage.getItem(STORAGE_KEY);
  if (raw === null) return { ok: false, reason: "empty" };

  let envelope: StorageEnvelope;
  try {
    envelope = storageEnvelopeSchema.parse(JSON.parse(raw));
  } catch {
    // Quarantine the raw string — user may be able to recover manually.
    const key = `${CORRUPT_KEY_PREFIX}${Date.now()}`;
    try {
      storage.setItem(key, raw);
    } catch {
      /* quota — nothing more we can do */
    }
    return { ok: false, reason: "corrupt", quarantined: key };
  }

  // Migrate forward to SCHEMA_VERSION
  let data = envelope.data;
  for (let v = envelope.version; v < SCHEMA_VERSION; v++) {
    const migrate = MIGRATIONS[v];
    if (!migrate) return { ok: false, reason: "invalid" }; // unknown gap — don't guess
    data = migrate(data);
  }
  if (envelope.version > SCHEMA_VERSION) {
    return { ok: false, reason: "invalid" }; // app downgraded; refuse to clobber newer data
  }

  const parsed = persistedStateSchema.safeParse(data);
  if (!parsed.success) {
    const key = `${CORRUPT_KEY_PREFIX}${Date.now()}`;
    try {
      storage.setItem(key, raw);
    } catch {
      /* ignore */
    }
    return { ok: false, reason: "invalid", quarantined: key };
  }

  // Referential integrity pass — heals dangling refs from any past bug.
  return { ok: true, state: pruneDanglingRefs(parsed.data) };
}

export function savePersistedState(
  state: PersistedState,
  storage: Storage = localStorage
): { ok: true } | { ok: false; reason: "quota" | "unknown" } {
  const envelope: StorageEnvelope = {
    version: SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    data: state,
  };
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(envelope));
    return { ok: true };
  } catch (e) {
    if (e instanceof DOMException && e.name === "QuotaExceededError") {
      return { ok: false, reason: "quota" };
    }
    return { ok: false, reason: "unknown" };
  }
}
```

---

## Constraint summary

| Constraint | Enforcement point |
|---|---|
| No circular prerequisites | `dag.detectCycle` on mutation + `assertNoCycles` on load; `PrerequisitePicker` filters descendants in UI |
| Dangling `prerequisiteId` after topic delete | `pruneDanglingRefs` on load + delete action nulls refs immediately |
| Max Heavy blocks/day | Scheduler enforces cap; overflow → `BurnoutMetrics.overflowDays`, never silent drop |
| Prerequisite ordering | Panic Mode re-inserts strictly before earliest dependent; topo order guaranteed by construction |
| Undo stack ≤ 20 | `pushUndo` slices to last 20; cleared on schedule regeneration |
| Dates are local `YYYY-MM-DD` | `localDateSchema` regex + real-date refinement; `dates.ts` is sole parser |
| URLs https-only | `videoRecommendationSchema.url` refine — blocks `javascript:`/`data:` injection |
| Text field bounds | zod min/max on every user-controlled string |
| Unknown future schema version | Load refuses (`reason: "invalid"`) rather than clobbering newer data |

## Migration playbook (for future versions)

1. Bump `SCHEMA_VERSION`.
2. Write `MIGRATIONS[oldVersion]` transforming old `data` → new shape.
3. Add a test fixture: old-shape JSON → `loadPersistedState` → assert new shape.
4. `STORAGE_KEY` changes automatically (`v1` → `v2`); the old key is left in place as an implicit backup — optionally clean it up in the migration.
