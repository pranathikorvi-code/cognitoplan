import { describe, expect, it } from "vitest";
import { rerouteMissed } from "../panicMode";
import { examIn, makeBlock, makeSettings, makeTopic } from "../../test/factories";
import { addDays, todayKey } from "../dates";
import type { StudyBlock } from "../../services/schema";

const TODAY = todayKey();

function pos(b: StudyBlock) {
  return (
    b.date +
    "|" +
    String(b.startMin).padStart(4, "0") +
    "|" +
    String(b.slotIndex).padStart(3, "0")
  );
}

describe("rerouteMissed — prerequisite path", () => {
  it("moves a missed prerequisite strictly before its dependent", () => {
    const prereq = makeTopic({ title: "Basics", load: "heavy" });
    const dep = makeTopic({
      title: "Advanced",
      load: "medium",
      prerequisiteId: prereq.id,
    });
    const topics = [prereq, dep];
    // Violation state: missed block sits AFTER the dependent.
    const missedBlock = makeBlock({
      topicId: prereq.id,
      date: TODAY,
      startMin: 1260,
      slotIndex: 1,
    });
    const depBlock = makeBlock({
      topicId: dep.id,
      date: TODAY,
      startMin: 1200,
      slotIndex: 0,
    });
    const res = rerouteMissed(
      [depBlock, missedBlock],
      topics,
      makeSettings(),
      missedBlock.id
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const m = res.blocks.find((b) => b.id === missedBlock.id)!;
    const d = res.blocks.find((b) => b.id === depBlock.id)!;
    expect(pos(m) < pos(d)).toBe(true);
    expect(res.banner.message).toContain("Basics");
    expect(res.banner.message).toContain("Advanced");
  });

  it("compresses a light review block when the target day is over capacity", () => {
    const prereq = makeTopic({ title: "Basics", load: "heavy" });
    const dep = makeTopic({
      title: "Advanced",
      load: "medium",
      prerequisiteId: prereq.id,
    });
    const reviewTopic = makeTopic({ title: "Flashcards", load: "light" });
    const topics = [prereq, dep, reviewTopic];

    // 7 blocks on one day > capacity 6 (2 per window × 3 windows, morning).
    const blocks: StudyBlock[] = [];
    for (let i = 0; i < 7; i++) {
      blocks.push(
        makeBlock({
          topicId: i === 0 ? prereq.id : i === 6 ? dep.id : reviewTopic.id,
          date: TODAY,
          startMin: 480 + i * 90 > 1410 ? 1410 : 480 + i * 90,
          slotIndex: i,
          kind: i === 3 ? "review" : "core",
          energySlot: "low",
        })
      );
    }
    const missed = blocks[0]; // prereq, at index 0
    // Put dependent LAST so missed must move ahead of it.
    const res = rerouteMissed(blocks, topics, makeSettings(), missed.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const compressed = res.blocks.filter((b) => b.status === "compressed");
    expect(compressed.length).toBe(1);
    expect(res.banner.compressedBlockId).toBe(compressed[0].id);
    expect(res.banner.message).toContain("Compressed");

    // Prerequisite still strictly before dependent.
    const m = res.blocks.find((b) => b.id === missed.id)!;
    const d = res.blocks.find((b) => b.topicId === dep.id && b.status !== "compressed")!;
    expect(pos(m) < pos(d)).toBe(true);
  });

  it("reports overload honestly when nothing is compressible", () => {
    const prereq = makeTopic({ title: "Basics", load: "heavy" });
    const dep = makeTopic({
      title: "Advanced",
      load: "medium",
      prerequisiteId: prereq.id,
    });
    const topics = [prereq, dep];

    // 7 blocks today, but fillers have dangling topicIds → not compressible.
    const blocks: StudyBlock[] = [
      makeBlock({ topicId: prereq.id, date: TODAY, startMin: 1260, slotIndex: 6 }),
      makeBlock({ topicId: dep.id, date: TODAY, startMin: 1200, slotIndex: 5 }),
      ...Array.from({ length: 5 }, (_, i) =>
        makeBlock({ topicId: "dangling-" + i, date: TODAY, startMin: 480 + i * 90, slotIndex: i })
      ),
    ];
    const res = rerouteMissed(blocks, topics, makeSettings(), blocks[0].id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.blocks.every((b) => b.status !== "compressed")).toBe(true);
    expect(res.banner.compressedBlockId).toBeNull();
    expect(res.banner.message).toContain("overloaded");
  });
});

describe("rerouteMissed — non-prerequisite path", () => {
  it("moves a non-prerequisite block to the least-loaded day", () => {
    const solo = makeTopic({ title: "Solo", load: "light", examDate: examIn(5) });
    const topics = [solo];
    const missed = makeBlock({ topicId: solo.id, date: TODAY, startMin: 480 });
    // Tomorrow heavily loaded; day after tomorrow empty.
    const blocks: StudyBlock[] = [
      missed,
      ...Array.from({ length: 4 }, (_, i) =>
        makeBlock({
          topicId: "other-" + i,
          date: addDays(TODAY, 1),
          startMin: 480 + i * 90,
          slotIndex: i,
        })
      ),
    ];
    const res = rerouteMissed(blocks, topics, makeSettings(), missed.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const m = res.blocks.find((b) => b.id === missed.id)!;
    expect(m.date).toBe(addDays(TODAY, 2));
    expect(res.banner.message).toContain("least-loaded");
  });
});

describe("rerouteMissed — errors", () => {
  it("returns error for unknown block id", () => {
    const res = rerouteMissed([], [], makeSettings(), "nope");
    expect(res.ok).toBe(false);
  });

  it("returns error when the topic was deleted", () => {
    const block = makeBlock({ topicId: "ghost" });
    const res = rerouteMissed([block], [], makeSettings(), block.id);
    expect(res.ok).toBe(false);
  });
});
