import type {
  AiSettings,
  StudyBlock,
  Topic,
} from "../services/schema";
import { DEFAULT_SETTINGS } from "../services/schema";
import { addDays, todayKey } from "../engine/dates";
import { uuid } from "../lib/id";

export function examIn(days: number): string {
  return addDays(todayKey(), days);
}

export function makeTopic(overrides: Partial<Topic> = {}): Topic {
  return {
    id: overrides.id ?? uuid(),
    title: overrides.title ?? "Test Topic",
    subject: overrides.subject ?? "Test Subject",
    examDate: overrides.examDate ?? examIn(7),
    load: overrides.load ?? "medium",
    prerequisiteId: overrides.prerequisiteId ?? null,
    createdAt: overrides.createdAt ?? new Date().toISOString(),
  };
}

export function makeSettings(overrides: Partial<AiSettings> = {}): AiSettings {
  return { ...DEFAULT_SETTINGS, ...overrides };
}

export function makeBlock(overrides: Partial<StudyBlock> = {}): StudyBlock {
  return {
    id: overrides.id ?? uuid(),
    topicId: overrides.topicId ?? uuid(),
    date: overrides.date ?? todayKey(),
    slotIndex: overrides.slotIndex ?? 0,
    startMin: overrides.startMin ?? 8 * 60,
    energySlot: overrides.energySlot ?? "mid",
    status: overrides.status ?? "scheduled",
    kind: overrides.kind ?? "core",
    absorbedFromBlockId: overrides.absorbedFromBlockId ?? null,
    completedAt: overrides.completedAt ?? null,
  };
}
