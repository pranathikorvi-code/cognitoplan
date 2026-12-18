/**
 * Insert a Light "review" block into the schedule's low-energy window.
 * Pure: returns a NEW blocks array (or error). No React, no storage.
 */
import type {
  AiSettings,
  LocalDate,
  StudyBlock,
} from "../services/schema";
import { addDays, todayKey } from "./dates";
import { energyWindows } from "./energy";
import { uuid } from "../lib/id";

export type InsertResult =
  | { ok: true; blocks: StudyBlock[]; block: StudyBlock }
  | { ok: false; error: string };

const SEARCH_DAYS = 7;

function live(blocks: StudyBlock[]): StudyBlock[] {
  return blocks.filter((b) => b.status !== "compressed");
}

export function insertReviewBlock(
  inputBlocks: StudyBlock[],
  topicId: string,
  settings: AiSettings
): InsertResult {
  const blocks = inputBlocks.map((b) => ({ ...b }));
  // topicId validity is the caller's responsibility (checked against topics).

  const today = todayKey();
  const windows = energyWindows(
    settings.peakEnergy,
    settings.earliestStartHour,
    settings.latestEndHour
  );
  const lowWin = windows.low;

  // Pick the least-loaded day in [today, today+6]; ties → earliest.
  let bestDate: LocalDate = today;
  let bestCount = Infinity;
  for (let i = 0; i < SEARCH_DAYS; i++) {
    const d = addDays(today, i);
    const count = live(blocks).filter((b) => b.date === d).length;
    if (count < bestCount) {
      bestCount = count;
      bestDate = d;
    }
  }

  // Position inside the low-energy window, after existing low blocks.
  const dayBlocks = live(blocks).filter((b) => b.date === bestDate);
  const lowBlocks = dayBlocks.filter((b) => b.energySlot === "low");
  const startMin = Math.min(
    lowWin.startMin + lowBlocks.length * 90,
    Math.max(lowWin.startMin, lowWin.endMin - 90)
  );

  const block: StudyBlock = {
    id: uuid(),
    topicId,
    date: bestDate,
    slotIndex: 0, // renumbered below
    startMin,
    energySlot: "low",
    status: "scheduled",
    kind: "review",
    absorbedFromBlockId: null,
    completedAt: null,
  };
  blocks.push(block);

  // Renumber that day chronologically.
  const day = blocks
    .filter((b) => b.date === bestDate && b.status !== "compressed")
    .sort((a, b) => a.startMin - b.startMin || a.slotIndex - b.slotIndex);
  day.forEach((b, i) => {
    b.slotIndex = i;
  });

  return { ok: true, blocks, block };
}
