/**
 * Versioned localStorage persistence: envelope → quarantine-on-corrupt →
 * migrate → zod-validate → prune dangling refs. See DATA_SCHEMA.md.
 */
import {
  CORRUPT_KEY_PREFIX,
  DEFAULT_STATE,
  SCHEMA_VERSION,
  STORAGE_KEY,
  persistedStateSchema,
  pruneDanglingRefs,
  storageEnvelopeSchema,
  type PersistedState,
  type StorageEnvelope,
} from "./schema";

export type LoadResult =
  | { ok: true; state: PersistedState; migrated: boolean }
  | {
      ok: false;
      reason: "empty" | "corrupt" | "invalid" | "future_version";
      quarantinedKey?: string;
    };

type Migration = (data: unknown) => unknown;
const MIGRATIONS: Record<number, Migration> = {
  // v1 → v2: StudyBlock gains `startMin`. Backfill a plausible time from
  // slotIndex; the next schedule regeneration overwrites with real values.
  1: (d) => {
    const s = d as { blocks?: { slotIndex?: number }[] };
    return {
      ...s,
      blocks: (s.blocks ?? []).map((b) => ({
        ...b,
        startMin: 8 * 60 + (b.slotIndex ?? 0) * 90,
      })),
    };
  },
};

function quarantine(storage: Storage, raw: string): string | undefined {
  const key = `${CORRUPT_KEY_PREFIX}${Date.now()}`;
  try {
    storage.setItem(key, raw);
    return key;
  } catch {
    return undefined; // quota exceeded — nothing more we can do
  }
}

export function loadPersistedState(
  storage: Storage = localStorage
): LoadResult {
  let raw = storage.getItem(STORAGE_KEY);
  // Legacy fallback: STORAGE_KEY embeds the schema version, so a version
  // bump orphans older saves. Look for the newest older-version key.
  if (raw === null) {
    for (let v = SCHEMA_VERSION - 1; v >= 1; v--) {
      const legacy = storage.getItem(`cognitoplan_state_v${v}`);
      if (legacy !== null) {
        raw = legacy;
        break;
      }
    }
  }
  if (raw === null) return { ok: false, reason: "empty" };

  let envelope: StorageEnvelope;
  try {
    envelope = storageEnvelopeSchema.parse(
      JSON.parse(raw)
    ) as StorageEnvelope;
  } catch {
    return {
      ok: false,
      reason: "corrupt",
      quarantinedKey: quarantine(storage, raw),
    };
  }

  if (envelope.version > SCHEMA_VERSION) {
    // App downgraded — refuse to clobber newer data.
    return { ok: false, reason: "future_version" };
  }

  let data = envelope.data;
  let migrated = false;
  for (let v = envelope.version; v < SCHEMA_VERSION; v++) {
    const migrate = MIGRATIONS[v];
    if (!migrate) {
      return {
        ok: false,
        reason: "invalid",
        quarantinedKey: quarantine(storage, raw),
      };
    }
    data = migrate(data);
    migrated = true;
  }

  const parsed = persistedStateSchema.safeParse(data);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "invalid",
      quarantinedKey: quarantine(storage, raw),
    };
  }

  // Referential integrity pass — heals dangling refs from any past bug.
  const state = pruneDanglingRefs(parsed.data);
  // Persist under the current key so the migrated copy becomes canonical.
  savePersistedState(state, storage);
  return { ok: true, state, migrated };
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

export { DEFAULT_STATE };
