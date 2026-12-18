/**
 * Panic Mode: re-route a missed study block.
 *
 * Prerequisite path — if the missed topic is required (transitively) by a
 * later scheduled block, the missed block is shifted strictly ahead of its
 * earliest dependent, compressing a low-value block when the target day is
 * over capacity.
 *
 * Non-prerequisite path — moved to the least-loaded day before its exam.
 *
 * Pure: clones inputs, returns { blocks, banner } | { error }. No React,
 * no storage, LocalDate strings only.
 */
import type {
  AiSettings,
  LocalDate,
  ReRouteBanner,
  StudyBlock,
  Topic,
} from "../services/schema";
import { addDays, diffDays, todayKey } from "./dates";
import { descendantsOf } from "./dag";
import {
  BLOCK_MINUTES,
  chronologicalWindows,
  energyWindows,
  windowCapacity,
} from "./energy";
import { formatDisplay } from "./dates";
import { formatTime } from "./energy";

export type PanicResult =
  | { ok: true; blocks: StudyBlock[]; banner: ReRouteBanner }
  | { ok: false; error: string };

const BLOCK_SPAN = BLOCK_MINUTES;

function liveBlocks(blocks: StudyBlock[]): StudyBlock[] {
  return blocks.filter((b) => b.status !== "compressed");
}

function overlaps(day: StudyBlock[], startMin: number, excludeId: string): boolean {
  return day.some(
    (b) =>
      b.id !== excludeId &&
      b.status !== "compressed" &&
      b.startMin < startMin + BLOCK_SPAN &&
      startMin < b.startMin + BLOCK_SPAN
  );
}

function dayCapacity(settings: AiSettings): number {
  const w = energyWindows(
    settings.peakEnergy,
    settings.earliestStartHour,
    settings.latestEndHour
  );
  return windowCapacity(w.peak) + windowCapacity(w.mid) + windowCapacity(w.low);
}

/** Renumber slotIndex for one day, chronological by startMin.
 *  `firstId` wins ties (used to force the rerouted block ahead). */
function renumberDay(blocks: StudyBlock[], date: LocalDate, firstId?: string) {
  const day = blocks
    .filter((b) => b.date === date && b.status !== "compressed")
    .sort((a, b) => {
      if (a.startMin !== b.startMin) return a.startMin - b.startMin;
      if (firstId) {
        if (a.id === firstId) return -1;
        if (b.id === firstId) return 1;
      }
      return a.slotIndex - b.slotIndex;
    });
  day.forEach((b, i) => {
    b.slotIndex = i;
  });
}

interface CompressCandidate {
  block: StudyBlock;
  score: number; // lower = better compression target
}

/**
 * Find a block worth compressing. Pass 1: review/light + unlinked.
 * Pass 2 (relaxed): any non-heavy unlinked block. Never compresses the
 * missed block, its dependents, or anything those depend on.
 */
function findCompressCandidate(
  blocks: StudyBlock[],
  topics: Topic[],
  excludeTopicIds: Set<string>,
  preferredDate: LocalDate
): StudyBlock | null {
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const scheduledTopicIds = new Set(
    liveBlocks(blocks).map((b) => b.topicId)
  );

  const candidates: CompressCandidate[] = [];
  for (const b of liveBlocks(blocks)) {
    if (excludeTopicIds.has(b.topicId)) continue;
    if (b.status !== "scheduled") continue;
    const t = topicById.get(b.topicId);
    if (!t) continue;

    // "Linked" = this topic is a prerequisite (transitive) of any scheduled topic.
    const hasScheduledDependent = [...descendantsOf(topics, t.id)].some((id) =>
      scheduledTopicIds.has(id)
    );
    const unlinked = !hasScheduledDependent && t.prerequisiteId === null;

    const isReviewOrLight = b.kind === "review" || t.load === "light";
    const isHeavy = t.load === "heavy";

    candidates.push({
      block: b,
      score:
        (unlinked ? 0 : 100) +
        (isReviewOrLight ? 0 : 50) +
        (isHeavy ? 200 : 0) +
        (b.date === preferredDate ? 0 : 10) +
        (b.kind === "review" ? 0 : 5),
    });
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.score - b.score);
  const best = candidates[0];
  // Never compress a heavy core block while anything lighter exists —
  // score ordering already ensures that; hard floor: skip heavy entirely
  // unless it's literally the only candidate.
  const topic = topicById.get(best.block.topicId);
  if (topic?.load === "heavy" && candidates.length > 1) {
    const nonHeavy = candidates.find(
      (c) => topicById.get(c.block.topicId)?.load !== "heavy"
    );
    if (nonHeavy) return nonHeavy.block;
  }
  return best.block;
}

function compressIfNeeded(
  blocks: StudyBlock[],
  topics: Topic[],
  settings: AiSettings,
  missedBlockId: string,
  protectedTopicIds: Set<string>,
  targetDate: LocalDate
): StudyBlock | null {
  const count = liveBlocks(blocks).filter((b) => b.date === targetDate).length;
  if (count <= dayCapacity(settings)) return null;
  const victim = findCompressCandidate(
    blocks,
    topics,
    protectedTopicIds,
    targetDate
  );
  if (!victim) return null;
  victim.status = "compressed";
  victim.absorbedFromBlockId = missedBlockId;
  return victim;
}

export function rerouteMissed(
  inputBlocks: StudyBlock[],
  topics: Topic[],
  settings: AiSettings,
  missedBlockId: string
): PanicResult {
  const idx = inputBlocks.findIndex((b) => b.id === missedBlockId);
  if (idx === -1) return { ok: false, error: "Study block not found." };

  const blocks = inputBlocks.map((b) => ({ ...b }));
  const missed = blocks[idx];
  const topic = topics.find((t) => t.id === missed.topicId);
  if (!topic) return { ok: false, error: "Topic no longer exists." };

  const topicById = new Map(topics.map((t) => [t.id, t]));
  const today = todayKey();
  const windows = energyWindows(
    settings.peakEnergy,
    settings.earliestStartHour,
    settings.latestEndHour
  );
  const earliestAllowedMin = settings.earliestStartHour * 60;

  // ── Dependent blocks: scheduled blocks whose topic transitively
  //    requires the missed topic ──
  const dependentTopicIds = descendantsOf(topics, topic.id);
  const dependentBlocks = liveBlocks(blocks)
    .filter(
      (b) =>
        b.id !== missed.id &&
        dependentTopicIds.has(b.topicId) &&
        b.status === "scheduled"
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.startMin - b.startMin ||
        a.slotIndex - b.slotIndex
    );
  const earliestDep = dependentBlocks[0] ?? null;

  // Topics we must never compress: missed topic + everything downstream.
  const protectedTopicIds = new Set<string>([
    topic.id,
    ...dependentTopicIds,
  ]);

  let compressed: StudyBlock | null = null;
  let banner: ReRouteBanner;
  const affectedDates = new Set<LocalDate>();

  if (earliestDep) {
    // ── PREREQUISITE PATH ──
    const depTopic = topicById.get(earliestDep.topicId);

    const candMin = earliestDep.startMin - BLOCK_SPAN;
    const sameDay = blocks.filter(
      (b) => b.date === earliestDep.date && b.status !== "compressed"
    );
    const gapFree =
      candMin >= earliestAllowedMin &&
      !overlaps(sameDay, candMin, missed.id);

    if (gapFree) {
      missed.date = earliestDep.date;
      missed.startMin = candMin;
    } else {
      const prevDate = addDays(earliestDep.date, -1);
      if (prevDate >= today) {
        const prevDay = blocks.filter(
          (b) => b.date === prevDate && b.status !== "compressed"
        );
        const maxStart = prevDay.length
          ? Math.max(...prevDay.map((b) => b.startMin))
          : -Infinity;
        const base = prevDay.length
          ? maxStart + BLOCK_SPAN
          : chronologicalWindows(windows)[0][1].startMin;
        missed.date = prevDate;
        missed.startMin = Math.min(base, 23 * 60);
      } else {
        // Dependent is today and no earlier gap exists — same time,
        // forced ahead in slot order.
        missed.date = earliestDep.date;
        missed.startMin = earliestDep.startMin;
        // Same startMin — renumberDay's firstId forces it ahead in order.
      }
    }
    missed.status = "scheduled";

    affectedDates.add(missed.date);
    affectedDates.add(earliestDep.date);

    compressed = compressIfNeeded(
      blocks,
      topics,
      settings,
      missed.id,
      protectedTopicIds,
      missed.date
    );
    if (compressed) affectedDates.add(compressed.date);

    const movedClause = `"${topic.title}" moved to ${formatDisplay(
      missed.date
    )} ${formatTime(missed.startMin)} — strictly ahead of "${
      depTopic?.title ?? "dependent topic"
    }", which requires it first.`;
    const compressClause = compressed
      ? ` Compressed "${
          topicById.get(compressed.topicId)?.title ?? "a review session"
        }" to make room.`
      : liveBlocks(blocks).filter((b) => b.date === missed.date).length >
        dayCapacity(settings)
      ? " No compressible review session was available — the day is overloaded."
      : "";

    banner = {
      missedBlockId: missed.id,
      missedTopicId: topic.id,
      message: movedClause + compressClause,
      movedTopicIds: [topic.id, ...(earliestDep ? [earliestDep.topicId] : [])],
      compressedBlockId: compressed?.id ?? null,
      createdAt: new Date().toISOString(),
    };
  } else {
    // ── NON-PREREQUISITE PATH ──
    // Move to the least-loaded day in [today, examDate]; ties → earliest.
    const exam = topic.examDate < today ? today : topic.examDate;
    const span = Math.max(0, diffDays(today, exam));

    let bestDate = missed.date;
    let bestScore: [number, number, number] | null = null;
    for (let i = 0; i <= span; i++) {
      const d = addDays(today, i);
      const day = liveBlocks(blocks).filter((b) => b.date === d);
      const heavy = day.filter((b) => {
        const t = topicById.get(b.topicId);
        return t?.load === "heavy";
      }).length;
      const score: [number, number, number] = [day.length, heavy, i];
      if (
        !bestScore ||
        score[0] < bestScore[0] ||
        (score[0] === bestScore[0] &&
          (score[1] < bestScore[1] ||
            (score[1] === bestScore[1] && score[2] < bestScore[2])))
      ) {
        bestScore = score;
        bestDate = d;
      }
    }

    const day = liveBlocks(blocks).filter((b) => b.date === bestDate);
    const maxStart = day.length
      ? Math.max(...day.map((b) => b.startMin))
      : chronologicalWindows(windows)[0][1].startMin - BLOCK_SPAN;
    missed.date = bestDate;
    missed.startMin = day.length
      ? Math.min(maxStart + BLOCK_SPAN, 23 * 60)
      : chronologicalWindows(windows)[0][1].startMin;
    missed.status = "scheduled";

    affectedDates.add(bestDate);

    compressed = compressIfNeeded(
      blocks,
      topics,
      settings,
      missed.id,
      protectedTopicIds,
      bestDate
    );
    if (compressed) affectedDates.add(compressed.date);

    banner = {
      missedBlockId: missed.id,
      missedTopicId: topic.id,
      message: `"${topic.title}" moved to ${formatDisplay(
        bestDate
      )} ${formatTime(missed.startMin)} — the next least-loaded day before your exam.${
        compressed
          ? ` Compressed "${
              topicById.get(compressed.topicId)?.title ?? "a review session"
            }" to keep the load balanced.`
          : ""
      }`,
      movedTopicIds: [topic.id],
      compressedBlockId: compressed?.id ?? null,
      createdAt: new Date().toISOString(),
    };
  }

  // Renumber slotIndex on every touched day; missed block wins startMin ties.
  for (const d of affectedDates) renumberDay(blocks, d, missed.id);
  if (compressed) renumberDay(blocks, compressed.date);

  return { ok: true, blocks, banner };
}
