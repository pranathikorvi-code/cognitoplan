import { describe, expect, it } from "vitest";
import { exportBackup, parseBackup } from "../backup";
import { DEFAULT_STATE, type PersistedState } from "../schema";
import { makeTopic } from "../../test/factories";

const sample: PersistedState = {
  ...DEFAULT_STATE,
  topics: [makeTopic({ title: "Calculus" })],
};

describe("backup export/import", () => {
  it("round-trips a valid backup", () => {
    const json = exportBackup(sample);
    const res = parseBackup(json);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.state.topics).toHaveLength(1);
      expect(res.state.topics[0].title).toBe("Calculus");
    }
  });

  it("accepts a bare PersistedState (no envelope)", () => {
    const res = parseBackup(JSON.stringify(sample));
    expect(res.ok).toBe(true);
  });

  it("rejects malformed JSON", () => {
    const res = parseBackup("{oops");
    expect(res.ok).toBe(false);
  });

  it("rejects wrong-shaped data with a helpful error", () => {
    const res = parseBackup(JSON.stringify({ hello: "world" }));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("validation");
  });

  it("rejects non-object input", () => {
    expect(parseBackup("42").ok).toBe(false);
    expect(parseBackup("null").ok).toBe(false);
  });
});
