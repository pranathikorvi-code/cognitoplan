/**
 * Prerequisite DAG operations. Pure functions over Topic[].
 * prerequisiteId edge: prerequisite → dependent (prereq must come FIRST).
 */
import type { Topic } from "../services/schema";

export class CycleError extends Error {
  constructor(public readonly topicIds: string[]) {
    super("Circular prerequisite dependency detected");
    this.name = "CycleError";
  }
}

/** Direct dependents map: prerequisiteId → [dependentIds] */
function dependentsMap(topics: Topic[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const t of topics) {
    if (!t.prerequisiteId) continue;
    const list = map.get(t.prerequisiteId) ?? [];
    list.push(t.id);
    map.set(t.prerequisiteId, list);
  }
  return map;
}

/**
 * Returns ids of all topics that (transitively) depend on `topicId` —
 * i.e. topics that would be scheduled AFTER it. Used to filter the
 * prerequisite picker so users can't create a cycle.
 */
export function descendantsOf(topics: Topic[], topicId: string): Set<string> {
  const deps = dependentsMap(topics);
  const out = new Set<string>();
  const stack = [...(deps.get(topicId) ?? [])];
  while (stack.length) {
    const id = stack.pop()!;
    if (out.has(id)) continue;
    out.add(id);
    stack.push(...(deps.get(id) ?? []));
  }
  return out;
}

/** All transitive prerequisites of `topicId` (topics that must come before). */
export function ancestorsOf(topics: Topic[], topicId: string): Set<string> {
  const byId = new Map(topics.map((t) => [t.id, t]));
  const out = new Set<string>();
  let cur = byId.get(topicId)?.prerequisiteId ?? null;
  while (cur && !out.has(cur)) {
    out.add(cur);
    cur = byId.get(cur)?.prerequisiteId ?? null;
  }
  return out;
}

/**
 * Topological order: prerequisites before dependents.
 * Throws CycleError if the graph contains a cycle.
 * Ties broken by examDate then title for deterministic output.
 */
export function topoSort(topics: Topic[]): Topic[] {
  const indeg = new Map<string, number>();
  const deps = dependentsMap(topics);
  const byId = new Map(topics.map((t) => [t.id, t]));

  for (const t of topics) {
    indeg.set(t.id, t.prerequisiteId ? 1 : 0);
  }

  // Kahn's algorithm with deterministic tie-break
  const ready = topics
    .filter((t) => (indeg.get(t.id) ?? 0) === 0)
    .sort(cmp);
  const out: Topic[] = [];

  while (ready.length) {
    const t = ready.shift()!;
    out.push(t);
    for (const depId of deps.get(t.id) ?? []) {
      const d = (indeg.get(depId) ?? 0) - 1;
      indeg.set(depId, d);
      if (d === 0) {
        const nt = byId.get(depId)!;
        // insert keeping `ready` sorted
        const i = ready.findIndex((r) => cmp(r, nt) > 0);
        if (i === -1) ready.push(nt);
        else ready.splice(i, 0, nt);
      }
    }
  }

  if (out.length !== topics.length) {
    const inCycle = topics.filter((t) => (indeg.get(t.id) ?? 0) > 0).map((t) => t.id);
    throw new CycleError(inCycle);
  }
  return out;

  function cmp(a: Topic, b: Topic): number {
    if (a.examDate !== b.examDate) return a.examDate < b.examDate ? -1 : 1;
    return a.title.localeCompare(b.title);
  }
}

/** True if adding `candidatePrereqId` to `topicId` would create a cycle. */
export function wouldCreateCycle(
  topics: Topic[],
  topicId: string,
  candidatePrereqId: string | null
): boolean {
  if (!candidatePrereqId) return false;
  if (candidatePrereqId === topicId) return true;
  // Cycle iff topicId is an ancestor of candidatePrereqId
  // (i.e. candidate already transitively requires topicId).
  const byId = new Map(topics.map((t) => [t.id, t]));
  let cur = byId.get(candidatePrereqId)?.prerequisiteId ?? null;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    if (cur === topicId) return true;
    seen.add(cur);
    cur = byId.get(cur)?.prerequisiteId ?? null;
  }
  return false;
}
