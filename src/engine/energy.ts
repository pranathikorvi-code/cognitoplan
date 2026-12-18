/**
 * Energy-window model: maps the user's Peak Energy preference onto three
 * daily windows (early / mid / late anchors) labeled peak / mid / low.
 * Pure functions — no React, no storage.
 */
import type { EnergySlot, PeakEnergy } from "../services/schema";

export interface EnergyWindow {
  startMin: number; // minutes since local midnight
  endMin: number;
}

export interface DayWindows {
  peak: EnergyWindow;
  mid: EnergyWindow;
  low: EnergyWindow;
}

export const BLOCK_MINUTES = 90;

/** Fixed daily anchors (3h each, first slot at 09:00 / 14:00 / 20:00).
 *  Clamped to user's start/end hours. */
const ANCHORS = {
  early: { start: 9 * 60, end: 12 * 60 },
  mid: { start: 14 * 60, end: 17 * 60 },
  late: { start: 20 * 60, end: 23 * 60 },
} as const;

/** Which anchor each energy label occupies, per peak-energy preference. */
const LABEL_TO_ANCHOR: Record<PeakEnergy, Record<EnergySlot, keyof typeof ANCHORS>> = {
  morning: { peak: "early", mid: "mid", low: "late" },
  afternoon: { mid: "early", peak: "mid", low: "late" },
  night: { low: "early", mid: "mid", peak: "late" },
};

export function energyWindows(
  peakEnergy: PeakEnergy,
  earliestStartHour = 8,
  latestEndHour = 22
): DayWindows {
  const lo = earliestStartHour * 60;
  const hi = latestEndHour * 60;
  const clamp = (w: { start: number; end: number }): EnergyWindow => ({
    startMin: Math.max(w.start, lo),
    endMin: Math.min(w.end, hi),
  });
  const map = LABEL_TO_ANCHOR[peakEnergy];
  const win = (slot: EnergySlot): EnergyWindow =>
    clamp(ANCHORS[map[slot]]);
  return { peak: win("peak"), mid: win("mid"), low: win("low") };
}

/** How many 90-min blocks fit in a window (min 1, even if clamped tiny). */
export function windowCapacity(w: EnergyWindow): number {
  return Math.max(1, Math.floor((w.endMin - w.startMin) / BLOCK_MINUTES));
}

/** Load → preferred energy slot. */
export function preferredSlotForLoad(load: "heavy" | "medium" | "light"): EnergySlot {
  return load === "heavy" ? "peak" : load === "medium" ? "mid" : "low";
}

/** Human label + first-slot time for each daily anchor. */
export const ANCHOR_INFO: Record<
  keyof typeof ANCHORS,
  { name: string; time: string }
> = {
  early: { name: "Morning", time: "09:00" },
  mid: { name: "Afternoon", time: "14:00" },
  late: { name: "Night", time: "20:00" },
};

/** Where a given load lands under the active peak preference. */
export function loadPlacement(
  peakEnergy: PeakEnergy,
  load: "heavy" | "medium" | "light"
): { name: string; time: string } {
  const anchor = LABEL_TO_ANCHOR[peakEnergy][preferredSlotForLoad(load)];
  return ANCHOR_INFO[anchor];
}

/** Windows in chronological order for a given peak preference. */
export function chronologicalWindows(w: DayWindows): [EnergySlot, EnergyWindow][] {
  return (Object.entries(w) as [EnergySlot, EnergyWindow][]).sort(
    (a, b) => a[1].startMin - b[1].startMin
  );
}

export function formatTime(min: number): string {
  const clamped = Math.min(Math.max(min, 0), 23 * 60 + 59);
  return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(
    clamped % 60
  ).padStart(2, "0")}`;
}
