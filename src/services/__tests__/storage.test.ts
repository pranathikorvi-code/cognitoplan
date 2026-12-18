import { describe, expect, it } from "vitest";
import {
  loadPersistedState,
  savePersistedState,
} from "../storage";
import {
  DEFAULT_STATE,
  SCHEMA_VERSION,
  STORAGE_KEY,
  CORRUPT_KEY_PREFIX,
  type PersistedState,
} from "../schema";

/** Minimal in-memory Storage implementation for Node test env. */
class MemStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

const state: PersistedState = {
  ...DEFAULT_STATE,
  settings: { ...DEFAULT_STATE.settings },
};

describe("loadPersistedState / savePersistedState", () => {
  it("returns 'empty' when nothing is stored", () => {
    const res = loadPersistedState(new MemStorage());
    expect(res).toEqual({ ok: false, reason: "empty" });
  });

  it("round-trips a valid state", () => {
    const s = new MemStorage();
    expect(savePersistedState(state, s).ok).toBe(true);
    const res = loadPersistedState(s);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.topics).toEqual([]);
      expect(res.state.settings.peakEnergy).toBe("morning");
    }
  });

  it("quarantines corrupted JSON and reports 'corrupt'", () => {
    const s = new MemStorage();
    s.setItem(STORAGE_KEY, "{not valid json!!!");
    const res = loadPersistedState(s);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.reason).toBe("corrupt");
      expect(res.quarantinedKey).toContain(CORRUPT_KEY_PREFIX);
      // The raw bytes are preserved for manual recovery.
      expect(s.getItem(res.quarantinedKey!)).toBe("{not valid json!!!");
    }
  });

  it("quarantines schema-invalid data and reports 'invalid'", () => {
    const s = new MemStorage();
    s.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: SCHEMA_VERSION,
        savedAt: new Date().toISOString(),
        data: { topics: "not-an-array" },
      })
    );
    const res = loadPersistedState(s);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("invalid");
  });

  it("refuses data from a newer schema version", () => {
    const s = new MemStorage();
    s.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: SCHEMA_VERSION + 5,
        savedAt: new Date().toISOString(),
        data: DEFAULT_STATE,
      })
    );
    const res = loadPersistedState(s);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("future_version");
  });

  it("migrates a v1 envelope found under the legacy key", () => {
    const s = new MemStorage();
    const v1State = {
      ...DEFAULT_STATE,
      topics: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          title: "Old Topic",
          subject: "Math",
          examDate: "2026-12-20",
          load: "medium",
          prerequisiteId: null,
          createdAt: new Date().toISOString(),
        },
      ],
      blocks: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          topicId: "22222222-2222-4222-8222-222222222222",
          date: "2026-12-20",
          slotIndex: 2,
          // no startMin — v1 shape
          energySlot: "mid",
          status: "scheduled",
          kind: "core",
          absorbedFromBlockId: null,
          completedAt: null,
        },
      ],
    };
    s.setItem(
      "cognitoplan_state_v1",
      JSON.stringify({
        version: 1,
        savedAt: new Date().toISOString(),
        data: v1State,
      })
    );
    const res = loadPersistedState(s);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.migrated).toBe(true);
      expect(res.state.blocks[0].startMin).toBe(8 * 60 + 2 * 90);
      // Migrated copy is re-saved under the current key.
      expect(s.getItem(STORAGE_KEY)).not.toBeNull();
    }
  });
});
