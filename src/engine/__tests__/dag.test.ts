import { describe, expect, it } from "vitest";
import {
  ancestorsOf,
  descendantsOf,
  topoSort,
  wouldCreateCycle,
  CycleError,
} from "../dag";
import { makeTopic } from "../../test/factories";

describe("topoSort", () => {
  it("orders prerequisites before dependents in a chain", () => {
    const a = makeTopic({ title: "A" });
    const b = makeTopic({ title: "B", prerequisiteId: a.id });
    const c = makeTopic({ title: "C", prerequisiteId: b.id });
    const order = topoSort([c, b, a]).map((t) => t.title);
    expect(order).toEqual(["A", "B", "C"]);
  });

  it("handles independent topics deterministically", () => {
    const a = makeTopic({ title: "Zeta", examDate: "2026-12-25" });
    const b = makeTopic({ title: "Alpha", examDate: "2026-12-20" });
    const order = topoSort([a, b]).map((t) => t.title);
    // No prerequisites — sorted by examDate then title.
    expect(order).toEqual(["Alpha", "Zeta"]);
  });

  it("throws CycleError on A → B → A", () => {
    const a = makeTopic({ title: "A" });
    const b = makeTopic({ title: "B", prerequisiteId: a.id });
    a.prerequisiteId = b.id;
    expect(() => topoSort([a, b])).toThrow(CycleError);
  });

  it("throws CycleError on self-loop", () => {
    const a = makeTopic({ title: "A" });
    a.prerequisiteId = a.id;
    expect(() => topoSort([a])).toThrow(CycleError);
  });

  it("returns empty array for no topics", () => {
    expect(topoSort([])).toEqual([]);
  });
});

describe("descendantsOf / ancestorsOf", () => {
  it("returns transitive dependents", () => {
    const a = makeTopic({ title: "A" });
    const b = makeTopic({ title: "B", prerequisiteId: a.id });
    const c = makeTopic({ title: "C", prerequisiteId: b.id });
    const d = makeTopic({ title: "D" });
    const desc = descendantsOf([a, b, c, d], a.id);
    expect(desc).toEqual(new Set([b.id, c.id]));
  });

  it("returns transitive ancestors", () => {
    const a = makeTopic({ title: "A" });
    const b = makeTopic({ title: "B", prerequisiteId: a.id });
    const c = makeTopic({ title: "C", prerequisiteId: b.id });
    expect(ancestorsOf([a, b, c], c.id)).toEqual(new Set([b.id, a.id]));
    expect(ancestorsOf([a, b, c], a.id)).toEqual(new Set());
  });
});

describe("wouldCreateCycle", () => {
  it("detects when candidate prereq already depends on the topic", () => {
    const a = makeTopic({ title: "A" });
    const b = makeTopic({ title: "B", prerequisiteId: a.id });
    // Making A depend on B would cycle: A → B → A
    expect(wouldCreateCycle([a, b], a.id, b.id)).toBe(true);
  });

  it("allows a fresh prerequisite", () => {
    const a = makeTopic({ title: "A" });
    const b = makeTopic({ title: "B" });
    expect(wouldCreateCycle([a, b], a.id, b.id)).toBe(false);
  });
});
