/**
 * Burnout risk + summary metrics. Pure derivation from topics/blocks/settings.
 * NEVER persisted — computed in selectors.
 */
import type {
  AiSettings,
  BurnoutLevel,
  LocalDate,
  StudyBlock,
  Topic,
} from "../services/schema";
import { diffDays, todayKey } from "./dates";

export interface SummaryMetrics {
  daysToExam: number | null; // null = no topics
  tasksScheduled: number; // blocks generated
  tasksTotal: number; // topics
  burnoutLevel: BurnoutLevel;
  heavyToday: number;
  heavyCap: number;
  overflowDays: number;
  blocksPerDay: number;
}

export function computeSummary(
  topics: Topic[],
  blocks: StudyBlock[],
  settings: AiSettings
): SummaryMetrics {
  const today = todayKey();

  const examDates = topics.map((t) => t.examDate).sort();
  const nearest = examDates[0] ?? null;
  const daysToExam = nearest ? diffDays(today, nearest) : null;

  // energySlot is the *window* a block landed in, not its load — heavy
  // counts must join blocks → topics.
  const loadById = new Map(topics.map((t) => [t.id, t.load]));
  const isHeavyBlock = (b: StudyBlock) =>
    loadById.get(b.topicId) === "heavy" && b.status === "scheduled";

  const heavyToday = blocks.filter((b) => b.date === today && isHeavyBlock(b))
    .length;

  // Count days exceeding the heavy cap
  const heavyByDay = new Map<LocalDate, number>();
  for (const b of blocks) {
    if (!isHeavyBlock(b)) continue;
    heavyByDay.set(b.date, (heavyByDay.get(b.date) ?? 0) + 1);
  }
  const overflowDays = [...heavyByDay.values()].filter(
    (n) => n > settings.heavyCapPerDay
  ).length;

  const daySet = new Set(blocks.map((b) => b.date));
  const blocksPerDay = daySet.size ? blocks.length / daySet.size : 0;

  // Burnout heuristic — deliberately simple and explainable:
  //  HIGH:     cap already exceeded somewhere, or >2 heavy blocks today
  //  MODERATE: exam within 3 days with heavy work remaining, or heavy today at cap,
  //            or avg load > 4 blocks/day
  //  LOW:      otherwise
  let level: BurnoutLevel = "low";
  const remainingHeavy = blocks.filter(isHeavyBlock).length;
  if (overflowDays > 0 || heavyToday > settings.heavyCapPerDay + 1) {
    level = "high";
  } else if (
    (daysToExam !== null && daysToExam <= 3 && remainingHeavy > 0) ||
    heavyToday >= settings.heavyCapPerDay ||
    blocksPerDay > 4
  ) {
    level = "moderate";
  }

  return {
    daysToExam,
    tasksScheduled: blocks.filter((b) => b.status !== "missed").length,
    tasksTotal: topics.length,
    burnoutLevel: level,
    heavyToday,
    heavyCap: settings.heavyCapPerDay,
    overflowDays,
    blocksPerDay,
  };
}
