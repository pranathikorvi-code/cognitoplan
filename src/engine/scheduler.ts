/**
 * Schedule generation, two passes:
 *  1. DAY ASSIGNMENT — topo-ordered topics → earliest-fit day binning with
 *     per-day Heavy cap and exam-date clamping.
 *  2. WINDOW LAYOUT — each day's topics placed into energy windows
 *     (Heavy→Peak, Medium→Mid, Light→Low; overflow → roomiest window),
 *     producing startMin + chronological slotIndex.
 * Pure function — no React, no storage, LocalDate strings only.
 */
import type {
  AiSettings,
  EnergySlot,
  LocalDate,
  StudyBlock,
  Topic,
} from "../services/schema";
import { addDays, maxDate, todayKey } from "./dates";
import { topoSort, CycleError } from "./dag";
import {
  BLOCK_MINUTES,
  chronologicalWindows,
  energyWindows,
  preferredSlotForLoad,
  windowCapacity,
  type DayWindows,
  type EnergyWindow,
} from "./energy";
import { uuid } from "../lib/id";

const ENERGY_ORDER: EnergySlot[] = ["peak", "mid", "low"];

/**
 * Pass 1: assign each topic a LocalDate.
 * Predecessor day ≤ dependent day; heavy cap per day; clamp to [today, examDate].
 */
function assignDays(
  ordered: Topic[],
  settings: AiSettings,
  dayCapacity: number
): Map<string, LocalDate> {
  const today = todayKey();
  const dayLoads = new Map<LocalDate, { heavy: number; count: number }>();
  const assignedDay = new Map<string, LocalDate>();

  for (const t of ordered) {
    let earliest = today;
    if (t.prerequisiteId) {
      const prereqDay = assignedDay.get(t.prerequisiteId);
      if (prereqDay) earliest = maxDate(earliest, prereqDay);
    }
    const latest = maxDate(today, t.examDate);

    let day = earliest;
    let guard = 0;
    for (;;) {
      const loads = dayLoads.get(day) ?? { heavy: 0, count: 0 };
      const fits =
        loads.count < dayCapacity &&
        (t.load !== "heavy" || loads.heavy < settings.heavyCapPerDay);
      if (fits || day >= latest || guard++ > 3650) break;
      day = addDays(day, 1);
    }
    if (day > latest) day = latest; // infeasible window — clamp; burnout flags it

    const loads = dayLoads.get(day) ?? { heavy: 0, count: 0 };
    if (t.load === "heavy") loads.heavy++;
    loads.count++;
    dayLoads.set(day, loads);
    assignedDay.set(t.id, day);
  }
  return assignedDay;
}

interface Placement {
  topic: Topic;
  startMin: number;
  energySlot: EnergySlot;
}

/**
 * Pass 2: lay out one day's topics into energy windows.
 * Each topic prefers its load's window; if full, takes the roomiest
 * remaining window. Overflow beyond all windows extends past the last
 * window's end (visible as an overloaded day — burnout metric surfaces it).
 */
function layoutDay(
  dayTopics: Topic[],
  topoRank: Map<string, number>,
  windows: DayWindows
): Placement[] {
  const sorted = [...dayTopics].sort(
    (a, b) => topoRank.get(a.id)! - topoRank.get(b.id)!
  );

  const capacity = new Map<EnergySlot, number>();
  const used = new Map<EnergySlot, number>();
  for (const slot of ENERGY_ORDER) {
    capacity.set(slot, windowCapacity(windows[slot]));
    used.set(slot, 0);
  }

  const placements: Placement[] = [];
  let overflowCount = 0;
  for (const t of sorted) {
    const preferred = preferredSlotForLoad(t.load);
    // Candidate order: preferred first, then remaining by free capacity desc.
    const candidates = [...ENERGY_ORDER].sort((a, b) => {
      if (a === preferred) return -1;
      if (b === preferred) return 1;
      return (
        capacity.get(b)! - used.get(b)! - (capacity.get(a)! - used.get(a)!)
      );
    });

    let slot: EnergySlot | null = null;
    for (const c of candidates) {
      if ((used.get(c) ?? 0) < (capacity.get(c) ?? 0)) {
        slot = c;
        break;
      }
    }

    let startMin: number;
    if (slot) {
      const w = windows[slot];
      startMin = w.startMin + (used.get(slot) ?? 0) * BLOCK_MINUTES;
      used.set(slot, (used.get(slot) ?? 0) + 1);
    } else {
      // All windows full — overflow after the chronologically-last window.
      // energySlot records the nominal window; startMin past latestEndHour
      // is what marks it as overflow (burnout metric surfaces the load).
      const chrono = chronologicalWindows(windows);
      const last = chrono[chrono.length - 1];
      slot = preferred;
      startMin = last[1].endMin + overflowCount * BLOCK_MINUTES;
      overflowCount++;
    }

    placements.push({ topic: t, startMin, energySlot: slot });
  }

  // Intra-day prerequisite repair: window assignment ignores ordering, so a
  // dependent can land in an earlier window than its prerequisite (e.g.
  // heavy→early peak vs medium→mid). Walk dependents forward in topo order
  // until each starts strictly after its prerequisite.
  const byTopicId = new Map(placements.map((p) => [p.topic.id, p]));
  for (const p of placements) {
    const preId = p.topic.prerequisiteId;
    if (!preId) continue;
    const pre = byTopicId.get(preId);
    if (!pre || p.startMin > pre.startMin) continue; // earlier day or already after
    let cand = pre.startMin + BLOCK_MINUTES;
    let guard = 0;
    while (
      guard++ < 100 &&
      placements.some(
        (q) =>
          q !== p &&
          q.startMin < cand + BLOCK_MINUTES &&
          cand < q.startMin + BLOCK_MINUTES
      )
    ) {
      cand += BLOCK_MINUTES;
    }
    p.startMin = cand;
  }

  // Chronological order → slotIndex assigned by caller.
  return placements.sort((a, b) => a.startMin - b.startMin);
}

export function generateSchedule(
  topics: Topic[],
  settings: AiSettings
): StudyBlock[] {
  if (topics.length === 0) return [];

  const ordered = topoSort(topics); // throws CycleError — caller surfaces it
  const windows = energyWindows(
    settings.peakEnergy,
    settings.earliestStartHour,
    settings.latestEndHour
  );
  // Total 90-min blocks a day can hold across all energy windows — days
  // beyond this spill to the next available day in assignDays.
  const dayCapacity = ENERGY_ORDER.reduce(
    (n, s) => n + windowCapacity(windows[s]),
    0
  );
  const assignedDay = assignDays(ordered, settings, dayCapacity);
  const topoRank = new Map(ordered.map((t, i) => [t.id, i]));

  const byDay = new Map<LocalDate, Topic[]>();
  for (const t of ordered) {
    const d = assignedDay.get(t.id)!;
    const list = byDay.get(d) ?? [];
    list.push(t);
    byDay.set(d, list);
  }

  const blocks: StudyBlock[] = [];
  for (const date of [...byDay.keys()].sort()) {
    const placements = layoutDay(byDay.get(date)!, topoRank, windows);
    placements.forEach((p, i) => {
      blocks.push({
        id: uuid(),
        topicId: p.topic.id,
        date,
        slotIndex: i,
        startMin: p.startMin,
        energySlot: p.energySlot,
        status: "scheduled",
        kind: "core",
        absorbedFromBlockId: null,
        completedAt: null,
      });
    });
  }
  return blocks;
}

export { CycleError };
export { formatTime } from "./energy";
export type { EnergyWindow, DayWindows };
