import { describe, expect, it } from "vitest";
import { makeFlashcards, splitSentences, summarize } from "../summarizer";
import { answerQuestion } from "../qa";
import { makeTopic } from "../../test/factories";
import type { StudyNote } from "../schema";

const LONG_TEXT = `Calculus is the mathematical study of continuous change. The derivative measures the instantaneous rate of change of a function at a point. Integration is the reverse process of differentiation and computes accumulated quantities. The fundamental theorem of calculus links these two operations together. Limits are the foundation of calculus and describe values that functions approach. Continuity means a function has no jumps, breaks, or holes. The chain rule allows differentiation of composite functions. Optimization problems apply derivatives to find maximum and minimum values. Separable differential equations can be solved by splitting variables on each side.`;

describe("summarizer", () => {
  it("produces at most maxBullets crisp bullets", () => {
    const bullets = summarize(LONG_TEXT, 5);
    expect(bullets.length).toBeGreaterThan(0);
    expect(bullets.length).toBeLessThanOrEqual(5);
  });

  it("preserves original sentence order in output", () => {
    const bullets = summarize(LONG_TEXT, 3);
    const sentences = splitSentences(LONG_TEXT);
    const idx = bullets.map((b) => sentences.findIndex((s) => s.startsWith(b.slice(0, 20))));
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });

  it("returns the flat text for very short input", () => {
    expect(summarize("Short note.")).toEqual(["Short note."]);
  });

  it("returns empty array for empty input", () => {
    expect(summarize("")).toEqual([]);
  });
});

describe("makeFlashcards", () => {
  it("generates up to `count` cards with non-empty front and back", () => {
    const cards = makeFlashcards(LONG_TEXT, 3);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.length).toBeLessThanOrEqual(3);
    for (const c of cards) {
      expect(c.front.length).toBeGreaterThan(0);
      expect(c.back.length).toBeGreaterThan(0);
      expect(c.front.length).toBeLessThanOrEqual(500);
    }
  });

  it("returns empty for empty input", () => {
    expect(makeFlashcards("")).toEqual([]);
  });
});

describe("answerQuestion (offline vault Q&A)", () => {
  const topic = makeTopic({ title: "Calculus Basics" });
  const note: StudyNote = {
    id: "n1",
    topicId: topic.id,
    text: "The derivative measures instantaneous rate of change. Integration reverses differentiation to compute accumulated area.",
    source: "typed",
    createdAt: new Date().toISOString(),
  };

  it("returns a cited answer when notes match the question", () => {
    const res = answerQuestion("what is a derivative?", [note], [topic]);
    expect(res.citations.length).toBeGreaterThan(0);
    expect(res.text).toContain("derivative");
    expect(res.citations[0].topicTitle).toContain("Calculus");
  });

  it("guides the user when the vault is empty", () => {
    const res = answerQuestion("anything?", [], [topic]);
    expect(res.text).toContain("empty");
    expect(res.citations).toEqual([]);
  });

  it("falls back to latest note summary when nothing matches", () => {
    const res = answerQuestion("xyzzy quantum banana", [note], [topic]);
    expect(res.text.length).toBeGreaterThan(0);
  });
});
