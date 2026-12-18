import type { Load, Topic } from "../services/schema";
import { addDays, todayKey } from "../engine/dates";
import { uuid } from "../lib/id";

interface SampleSeed {
  title: string;
  subject: string;
  load: Load;
  /** exam offset in days from today */
  examInDays: number;
  /** index of prerequisite within this array, or null */
  prereqIndex: number | null;
}

const SEED: SampleSeed[] = [
  // ── Calculus (exam in 7 days) — 3-step chain ──
  { title: "Calculus Basics", subject: "Calculus", load: "heavy", examInDays: 7, prereqIndex: null },
  { title: "Integration Techniques", subject: "Calculus", load: "heavy", examInDays: 7, prereqIndex: 0 },
  { title: "Differential Equations", subject: "Calculus", load: "heavy", examInDays: 7, prereqIndex: 1 },
  // ── Organic Chemistry (exam in 5 days) — 2-step chain ──
  { title: "Nomenclature & Functional Groups", subject: "Organic Chemistry", load: "medium", examInDays: 5, prereqIndex: null },
  { title: "Reaction Mechanisms", subject: "Organic Chemistry", load: "heavy", examInDays: 5, prereqIndex: 3 },
  { title: "Spectroscopy Basics", subject: "Organic Chemistry", load: "light", examInDays: 5, prereqIndex: null },
  // ── Modern History (exam in 4 days) — 2-step chain ──
  { title: "Cold War Origins", subject: "Modern History", load: "light", examInDays: 4, prereqIndex: null },
  { title: "Decolonization Movements", subject: "Modern History", load: "medium", examInDays: 4, prereqIndex: 6 },
  { title: "Historiography Methods", subject: "Modern History", load: "light", examInDays: 4, prereqIndex: null },
  { title: "Essay Planning & Outlines", subject: "Modern History", load: "light", examInDays: 4, prereqIndex: 8 },
];

/** Build 10 realistic topics with dates relative to today. */
export function buildSampleTopics(): Topic[] {
  const today = todayKey();
  const ids: string[] = [];
  const now = new Date().toISOString();

  return SEED.map((s) => {
    const id = uuid();
    ids.push(id);
    return {
      id,
      title: s.title,
      subject: s.subject,
      examDate: addDays(today, s.examInDays),
      load: s.load,
      prerequisiteId: s.prereqIndex === null ? null : ids[s.prereqIndex],
      createdAt: now,
    };
  });
}
