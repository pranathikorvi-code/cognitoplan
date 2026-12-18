import { describe, expect, it } from "vitest";
import { generateSchedule, CycleError } from "../scheduler";
import { examIn, makeSettings, makeTopic } from "../../test/factories";
import { todayKey, addDays } from "../dates";
import type { Topic } from "../../services/schema";

function heavyCountOn(blocks: ReturnType<typeof generateSchedule>, topics: Topic[], date: string) {
  const loadById = new Map(topics.map((t) => [t.id, t.load]));
  return blocks.filter(
    (b) => b.date === date && loadById.get(b.topicId) === "heavy"
  ).length;
}

describe("generateSchedule", () => {
  it("returns empty array for no topics", () => {
    expect(generateSchedule([], makeSettings())).toEqual([]);
  });

  it("maps loads to energy slots (heavy→peak, medium→mid, light→low)", () => {
    const topics = [
      makeTopic({ title: "H", load: "heavy", examDate: examIn(5) }),
      makeTopic({ title: "M", load: "medium", examDate: examIn(5) }),
      makeTopic({ title: "L", load: "light", examDate: examIn(5) }),
    ];
    const blocks = generateSchedule(topics, makeSettings({ peakEnergy: "morning" }));
    const byTitle = (title: string) =>
      blocks.find((b) => topics.find((t) => t.id === b.topicId)?.title === title)!;
    expect(byTitle("H").energySlot).toBe("peak");
    expect(byTitle("M").energySlot).toBe("mid");
    expect(byTitle("L").energySlot).toBe("low");
  });

  it("places heavy blocks in the morning peak window", () => {
    const t = makeTopic({ load: "heavy", examDate: examIn(5) });
    const [b] = generateSchedule([t], makeSettings({ peakEnergy: "morning" }));
    // Morning peak = early anchor 8:00–11:00
    expect(b.startMin).toBeGreaterThanOrEqual(8 * 60);
    expect(b.startMin).toBeLessThan(11 * 60);
  });

  it("moves heavy blocks to the mid window for afternoon peak", () => {
    const t = makeTopic({ load: "heavy", examDate: examIn(5) });
    const [b] = generateSchedule([t], makeSettings({ peakEnergy: "afternoon" }));
    // Afternoon peak = mid anchor 13:00–16:00
    expect(b.startMin).toBeGreaterThanOrEqual(13 * 60);
    expect(b.startMin).toBeLessThan(16 * 60);
  });

  it("moves heavy blocks to the late window for night peak", () => {
    const t = makeTopic({ load: "heavy", examDate: examIn(5) });
    const [b] = generateSchedule([t], makeSettings({ peakEnergy: "night" }));
    // Night peak = late anchor 19:00–22:00
    expect(b.startMin).toBeGreaterThanOrEqual(19 * 60);
    expect(b.startMin).toBeLessThan(22 * 60);
  });

  it("enforces the heavy cap per day", () => {
    const topics = Array.from({ length: 6 }, (_, i) =>
      makeTopic({ title: `Heavy ${i}`, load: "heavy", examDate: examIn(3) })
    );
    const blocks = generateSchedule(topics, makeSettings({ heavyCapPerDay: 2 }));
    const dates = [...new Set(blocks.map((b) => b.date))];
    for (const d of dates) {
      expect(heavyCountOn(blocks, topics, d)).toBeLessThanOrEqual(2);
    }
  });

  it("keeps prerequisites on the same day or earlier than dependents", () => {
    const prereq = makeTopic({ title: "Basics", load: "medium", examDate: examIn(5) });
    const dep = makeTopic({
      title: "Advanced",
      load: "heavy",
      examDate: examIn(5),
      prerequisiteId: prereq.id,
    });
    const blocks = generateSchedule([dep, prereq], makeSettings({ peakEnergy: "morning" }));
    const prereqBlock = blocks.find((b) => b.topicId === prereq.id)!;
    const depBlock = blocks.find((b) => b.topicId === dep.id)!;
    expect(depBlock.date >= prereqBlock.date).toBe(true);
  });

  it("orders a same-day prerequisite strictly before its dependent", () => {
    // Both scheduled today in the same window capacity — dependent must
    // have a later startMin than its prerequisite.
    const prereq = makeTopic({ title: "Basics", load: "heavy", examDate: examIn(5) });
    const dep = makeTopic({
      title: "Advanced",
      load: "heavy",
      examDate: examIn(5),
      prerequisiteId: prereq.id,
    });
    const settings = makeSettings({ peakEnergy: "morning", heavyCapPerDay: 2 });
    const blocks = generateSchedule([prereq, dep], settings);
    const pb = blocks.find((b) => b.topicId === prereq.id)!;
    const db = blocks.find((b) => b.topicId === dep.id)!;
    if (pb.date === db.date) {
      expect(db.startMin).toBeGreaterThan(pb.startMin);
    }
  });

  it("keeps a same-day dependent after its prerequisite across mixed loads", () => {
    // Regression: medium prerequisite (mid window) + heavy dependent
    // (peak window). Morning peak = early window, so naive window
    // placement would put the dependent BEFORE the prerequisite.
    for (const peakEnergy of ["morning", "afternoon", "night"] as const) {
      const prereq = makeTopic({ title: "Basics", load: "medium", examDate: examIn(5) });
      const dep = makeTopic({
        title: "Advanced",
        load: "heavy",
        examDate: examIn(5),
        prerequisiteId: prereq.id,
      });
      const settings = makeSettings({ peakEnergy, heavyCapPerDay: 2 });
      const blocks = generateSchedule([prereq, dep], settings);
      const pb = blocks.find((b) => b.topicId === prereq.id)!;
      const db = blocks.find((b) => b.topicId === dep.id)!;
      if (pb.date === db.date) {
        expect(db.startMin, `peak=${peakEnergy}`).toBeGreaterThan(pb.startMin);
      } else {
        expect(db.date > pb.date, `peak=${peakEnergy}`).toBe(true);
      }
    }
  });

  it("clamps past exam dates to today instead of scheduling in the past", () => {
    const t = makeTopic({ examDate: addDays(todayKey(), -3) });
    const blocks = generateSchedule([t], makeSettings());
    expect(blocks[0].date).toBe(todayKey());
  });

  it("handles 20 topics due in 2 days without hanging", () => {
    const topics = Array.from({ length: 20 }, (_, i) =>
      makeTopic({
        title: `Topic ${i}`,
        load: i % 3 === 0 ? "heavy" : i % 3 === 1 ? "medium" : "light",
        examDate: examIn(2),
      })
    );
    const start = Date.now();
    const blocks = generateSchedule(topics, makeSettings());
    expect(Date.now() - start).toBeLessThan(500);
    expect(blocks.length).toBe(20);
    // Every block must land on or before the exam date.
    const exam = examIn(2);
    for (const b of blocks) expect(b.date <= exam).toBe(true);
  });

  it("throws CycleError rather than looping on cyclic input", () => {
    const a = makeTopic({ title: "A" });
    const b = makeTopic({ title: "B", prerequisiteId: a.id });
    a.prerequisiteId = b.id;
    expect(() => generateSchedule([a, b], makeSettings())).toThrow(CycleError);
  });
});
