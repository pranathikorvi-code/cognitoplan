# CognitoPlan — Application Architecture

**Version:** 1.0
**Stack:** React + TypeScript + Vite + Tailwind CSS · Zustand (persist) · Vitest + fast-check + Playwright
**Constraint:** 100% client-side, zero backend, zero auth, zero required paid APIs.

---

## 1. Design Principles

1. **Engine/UI separation is absolute.** Everything in `src/engine/` and `src/services/` is pure TypeScript — no React imports, no DOM access, no `localStorage` reads inside the engine. The engine receives data and returns data; the store owns persistence. This makes the scheduler, DAG, Panic Mode, YouTube ranking, and summarizer independently unit-testable and reusable if a native shell ever appears.
2. **Derived vs. materialized state is explicit.** The *schedule* is a materialized artifact (stored, because Panic Mode mutates it and Undo needs snapshots). *Burnout risk, countdown, balanced counts* are always derived at render time — never stored, so they can't drift out of sync.
3. **Every external capability has a keyless path.** YouTube, AI summarization, Q&A, and flashcards all degrade gracefully. Live APIs are progressive enhancement, never a dependency.
4. **Demo reliability over features.** No runtime CDN dependencies (fonts bundled or system), no analytics, no network calls on the golden path.

---

## 2. Project Folder Structure

```
cognitoplan/
├── index.html
├── vite.config.ts
├── tsconfig.json                  # strict mode
├── tailwind.config.ts
├── playwright.config.ts
├── package.json
├── public/
│   └── manifest.webmanifest       # installable PWA shell
│
├── src/
│   ├── main.tsx
│   ├── App.tsx                    # providers + layout shell
│   ├── index.css                  # tailwind + glassmorphism tokens
│   │
│   ├── engine/                    # ═══ PURE TS — NO React, NO DOM ═══
│   │   ├── types.ts               # Task, Exam, Load, EnergySlot,
│   │   │                          # ScheduleBlock, PanicEvent, Schedule
│   │   ├── dates.ts               # local-date utils: addDays, diffDays,
│   │   │                          # startOfWeek, toKey (YYYY-MM-DD)
│   │   ├── dag.ts                 # buildDAG, topoSort, detectCycle,
│   │   │                          # dependentsOf (transitive), ancestorsOf
│   │   ├── scheduler.ts           # generateSchedule(tasks, prefs) → Schedule
│   │   │                          #   topo-order → day-bin packing →
│   │   │                          #   energy-slot mapping → heavy cap
│   │   ├── panicMode.ts           # rerouteMissed(schedule, taskId)
│   │   │                          #   → { schedule, panicEvent } | { error }
│   │   ├── reviewInsert.ts        # insertReviewBlock(schedule, topicId)
│   │   │                          #   ("Schedule Light Review" feedback loop)
│   │   ├── burnout.ts             # computeBurnoutRisk, heavyCapOverflow
│   │   ├── countdown.ts           # nearestExamCountdown
│   │   └── __tests__/
│   │       ├── dag.test.ts
│   │       ├── scheduler.test.ts
│   │       ├── panicMode.test.ts
│   │       ├── reviewInsert.test.ts
│   │       └── properties.test.ts # fast-check: order invariants on
│   │                              # random DAGs, heavy-cap invariant
│   │
│   ├── services/                  # ═══ Browser adapters — still React-free ═══
│   │   ├── storage.ts             # versioned localStorage wrapper:
│   │   │                          #   load() → migrate → zod-validate →
│   │   │                          #   quarantine-on-corrupt
│   │   ├── schema.ts              # zod schemas = single source of truth
│   │   │                          #   for persisted shapes
│   │   ├── youtube.ts             # resolveLesson(topic) → LessonResult[]
│   │   │                          #   curated path + API v3 path + fallback
│   │   ├── youtubeCurated.ts      # bundled channel/video dataset
│   │   ├── ai.ts                  # generate(prompt, opts) — provider-agnostic
│   │   │                          #   gemini | groq | null(local-only)
│   │   ├── summarizer.ts          # extractive summarizer (freq+position)
│   │   ├── flashcards.ts          # sentence segmentation → card extraction
│   │   ├── qa.ts                  # TF-IDF retrieval over notes → cited answer
│   │   ├── ics.ts                 # wraps `ics` pkg → .ics string
│   │   └── backup.ts              # exportJSON / importJSON + validation
│   │
│   ├── state/
│   │   ├── store.ts               # zustand store, persist middleware →
│   │   │                          #   services/storage.ts adapter
│   │   ├── slices.ts              # tasks | schedule | notes | settings | ui
│   │   └── undo.ts                # snapshot stack: push/undo/clear,
│   │                              #   capped at 20, deep-cloned blocks
│   │
│   ├── hooks/
│   │   ├── useSchedule.ts         # memoized selectors: weekView, summary
│   │   ├── usePomodoro.ts         # timer state machine
│   │   ├── useAssistant.ts        # drawer actions → services calls
│   │   └── usePanicMode.ts        # reroute + banner + undo wiring
│   │
│   ├── components/
│   │   ├── layout/
│   │   │   ├── AppShell.tsx
│   │   │   ├── SummaryBar.tsx     # countdown | balanced | burnout risk
│   │   │   └── PanicBanner.tsx    # what moved + why + Undo
│   │   ├── schedule/
│   │   │   ├── WeekView.tsx
│   │   │   ├── DayColumn.tsx
│   │   │   ├── StudyBlock.tsx     # checkbox, load badge, energy slot,
│   │   │   │                      # Watch lesson, Panic, Notes buttons
│   │   │   └── OverflowWarning.tsx
│   │   ├── input/
│   │   │   ├── TaskForm.tsx       # incl. PrerequisitePicker (cycle-filtered)
│   │   │   ├── TaskList.tsx       # edit/delete tasks, prereq display
│   │   │   └── SampleLoader.tsx   # "Load Sample Exam Week"
│   │   ├── drawer/
│   │   │   ├── AssistantDrawer.tsx
│   │   │   ├── NotesEditor.tsx    # per-topic notes CRUD
│   │   │   ├── CheatSheet.tsx     # summarize output
│   │   │   ├── FlashcardDeck.tsx  # cards + "Schedule Light Review"
│   │   │   └── QAPanel.tsx        # ask question → cited answer
│   │   ├── timer/
│   │   │   └── PomodoroModal.tsx
│   │   ├── settings/
│   │   │   └── SettingsModal.tsx  # peak energy, heavy cap, API keys, backup
│   │   └── ui/                    # hand-rolled primitives:
│   │       ├── GlassCard.tsx      # backdrop-blur, white/5 borders
│   │       ├── Badge.tsx, Button.tsx, Modal.tsx, Toast.tsx
│   │
│   └── lib/
│       ├── cn.ts                  # classnames helper
│       └── format.ts              # date/relative-time display
│
└── tests/
    └── e2e/
        └── golden-path.spec.ts    # sample → schedule → panic → undo → export
```

**Dependency rule (enforced by convention + lint boundaries):**
`components/ → hooks/ → state/ → engine/ + services/`. Services never import from state; engine never imports from anything outside `engine/`.

---

## 3. Frontend UI & State Flow

### 3.1 Store shape (single Zustand store, persisted)

```ts
interface AppState {
  tasks: Task[];              // user input, source of truth
  schedule: Schedule | null;  // materialized blocks + panicEvents
  notes: Record<topicId, Note[]>;
  settings: Settings;         // peakEnergy, heavyCapPerDay, apiKeys, workHours
  undoStack: ScheduleSnapshot[];   // capped at 20
  ui: { drawerOpen, activeTopicId, toasts };
}
```

`Schedule` is **stored, not derived**, because Panic Mode mutates it and Undo must restore prior states. It is regenerated (history cleared) whenever `tasks` or core `settings` change.

### 3.2 Derived values (computed in selectors, never stored)

- `weekView`: schedule blocks grouped by local date
- `summaryBar`: `{ daysToExam, tasksScheduled/total, burnoutRisk }` via `engine/burnout.ts` + `countdown.ts`
- `prereqWarnings`: blocks scheduled same-day-or-after dependents ("tight" flag)

### 3.3 Key flows

**Generate:**
```
TaskForm submit → validate (schema + dag.detectCycle)
  → store.addTask → useEffect watcher: tasks changed?
  → engine.scheduler.generateSchedule(tasks, settings)
  → store.setSchedule(result) + undoStack.clear()
```

**Complete a block:** checkbox → `store.toggleBlock(id)` → derived counters update. No engine call.

**Panic Mode (the critical path):**
```
StudyBlock "Panic" → usePanicMode.missed(blockId)
  → engine.panicMode.rerouteMissed(schedule, taskId)
       ├─ walk dependentsOf(taskId) transitively → earliest dependent
       ├─ find lowest-impact Light block to compress
       ├─ topological re-insert: missed task strictly before dependent
       └─ returns { schedule', panicEvent } | { error: infeasible }
  → undo.push(snapshot(schedule))          // BEFORE mutation
  → store.setSchedule(schedule')
  → store.setPanicEvent(event)             // drives PanicBanner
  → banner: "X moved ahead of Y because Y requires X" + [Undo] [Watch lesson]
```

**Undo:**
```
PanicBanner "Undo" (or Ctrl+Z) → undo.pop() → store.setSchedule(snapshot)
  → panicEvent cleared → banner dismissed
```
Undo stack entries are `{ schedule, panicEvent, timestamp }`. Capped at 20; regeneration clears it (documented behavior per edge case #14).

**Schedule Light Review (AI → schedule feedback loop):**
```
FlashcardDeck "Schedule Light Review" → engine.reviewInsert.insertReviewBlock
  → finds lowest-load-impact open slot → inserts Light block tagged
    { kind: 'review', sourceTopicId }
  → pushes undo snapshot → banner-lite toast "Review scheduled for Fri"
```

### 3.4 UI architecture notes

- **WeekView** is the primary surface: 7-column grid (or stacked list on mobile), each `DayColumn` renders `StudyBlock`s sorted by slot.
- **AssistantDrawer** is a slide-over (fixed right panel, ~400px) mounted once in `AppShell`; all assistant actions dispatch through `useAssistant` so components stay dumb.
- **PomodoroModal** is per-block; timer is local component state (not persisted) — pausing on close is acceptable for MVP.
- Glassmorphism is pure Tailwind: `bg-zinc-950/80 backdrop-blur-xl border border-white/10`. Transitions via `transition-all duration-300`; drawer via translate-x. **No framer-motion** — CSS is sufficient and removes a dependency.

---

## 4. Client-side Storage & Schema Versioning

### 4.1 Storage adapter (`services/storage.ts`)

```
localStorage key: "cognitoplan:v{N}"
Envelope: { version: number, savedAt: string, data: PersistedState }
```

**Load path:**
```
read key → JSON.parse (try/catch)
  → zod.safeParse against schema for its version
    → fail? → copy raw string to "cognitoplan:corrupt:{ts}" quarantine key
            → return DEFAULT_STATE + toast "Previous data was corrupted —
              a backup copy was preserved"
  → migrations[v..current].reduce(migrate)
  → return validated state
```

**Save path:** Zustand `persist` middleware → custom `storage` adapter → `JSON.stringify(envelope)` → `setItem`. Wrapped in try/catch for `QuotaExceededError` → toast "Storage full — export a backup in Settings."

### 4.2 Versioning rules

- `schema.ts` is the **single source of truth** — engine types and zod schemas are kept structurally identical (zod `z.infer` can even generate the TS types, eliminating drift).
- Every persisted-shape change requires: bump `version`, append a migration function `migrate_{N-1}_to_{N}`, add a test fixture of the old shape.
- `undoStack` and `schedule` are persisted (Panic Mode state survives reload); `ui` slice is `partialize`-excluded.
- **Backup/restore**: Settings exports `envelope` JSON (includes version → re-import runs normal migration path, so old backups keep working).

### 4.3 Date storage

All dates stored as **`YYYY-MM-DD` local-date strings**, never `Date` objects, never ISO timestamps. `engine/dates.ts` is the only module allowed to parse/format them (see Risks §7.2).

---

## 5. YouTube Recommender Flow

```
StudyBlock / PanicBanner "Watch lesson"
  → services/youtube.resolveLesson(topic, settings)
      │
      ├─ STEP 1 — keyword match against youtubeCurated.ts
      │     (subject/topic → channel map; e.g. "calculus" → 3Blue1Brown,
      │      "organic chemistry" → Khan Academy)
      │     → returns curated cards: {title, channel, subs, duration,
      │       ratingBadge?, url}
      │
      ├─ STEP 2 — if settings.youtubeApiKey present:
      │     GET youtube.googleapis.com/youtube/v3/search
      │       ?q="{topic} {subject} lecture"&type=video&order=viewCount
      │       &key={key}&maxResults=5
      │     → map items → cards with REAL viewCount/duration
      │     → on error/quota: fall through silently to STEP 3
      │
      └─ STEP 3 — smart fallback:
            youtube.com/results?search_query={topic}+{subject}
              &sp=CAM%253D   (view-count sort param)
            rendered as "Explore on YouTube ↗" card —
            NO fabricated metrics (N5 compliance)
```

- **Caching:** API results cached in-memory per session (Map<queryKey, result>, TTL ~1h). Not persisted — keeps storage lean and avoids stale-data bugs.
- **Key handling:** `settings.apiKeys.youtube` lives in localStorage, masked in UI (password input), sent only as `?key=` to googleapis.com. Clear disclosure text in Settings.
- **Panic Mode integration:** banner's "Watch lesson" calls the same `resolveLesson` for the missed topic — one code path, consistent UX.

---

## 6. Personal AI Study Assistant Flow

### 6.1 Notes model

`notes: Record<topicId, Note[]>` where `Note = { id, text, source: 'typed'|'video'|'ai', createdAt }`. Notes are **plain text** — rendered via React text nodes only (XSS-safe by default, see §7.3).

### 6.2 Three capabilities, one provider interface

```
useAssistant action → services/ai.generate(prompt, { provider, key })
   ├─ provider = 'gemini' → POST generativelanguage.googleapis.com
   │     /v1beta/models/gemini-2.0-flash:generateContent?key=...
   ├─ provider = 'groq'   → POST api.groq.com/openai/v1/chat/completions
   │     (OpenAI-compatible; model: llama-3.1-8b-instant — fast for demo)
   └─ provider = null OR call fails → LOCAL path:
         summarize   → services/summarizer.extractive(text)
         flashcards  → services/flashcards.makeCards(text)
         catchUpBrief→ summarizer + top-scored prerequisite sentences
         qa          → services/qa.answer(question, notesCorpus)
                        (TF-IDF retrieval → top passages cited by note id)
```

**Design rule:** the local path is not a degraded stub — it's the default. LLM output replaces it only when a key exists *and* the call succeeds. UI shows a small badge ("Local AI" vs "Gemini") so users know which path produced output.

### 6.3 Local algorithm summaries (kept deliberately simple)

- **Summarizer:** sentence-segment → tokenize → word-frequency (minus stopwords) + position bonus (first/last sentences) → top-N by score → ordered output. Good enough for <2k-word notes.
- **Flashcards:** segment sentences → score by keyword density → front = high-density noun phrase/keyword, back = full sentence. Cap at ~10 cards.
- **Q&A:** TF-IDF vectors over note sentences; cosine similarity vs. question; return top-3 passages with `noteId` citations. Answers are extracts, not generated prose — honest and robust offline.

### 6.4 "Schedule Light Review" feedback loop

```
FlashcardDeck/ CheatSheet → "Schedule Light Review"
  → confirm topic → engine.reviewInsert.insertReviewBlock(schedule, topicId)
  → engine picks lowest-impact slot (existing Light block merged if possible,
    else earliest open low-energy slot before next Heavy block)
  → undo.push → store.setSchedule → toast confirmation
```

The inserted block is tagged `kind: 'review'` so it renders distinctly and is preferred as compression fodder by future Panic Mode runs (it *is* the compressible resource).

---

## 7. End-to-End Data Flow

```
INPUT                ENGINE (pure)              STATE              UI
─────                ─────────────              ─────              ──
TaskForm ──validate──▶ dag.detectCycle ─────────▶ store.tasks ────▶ TaskList
   │                      │ cycle? → error toast
   │                      ▼ ok
   │                 scheduler.generateSchedule
   │                      │ topo-sort → pack → cap
   │                      ▼
   │                 Schedule{blocks, events} ──▶ store.schedule ─▶ WeekView
   │                                                              StudyBlock
   │                                        ┌─────────────────────┤
   │ Panic click                            │                     │
   ▼                                        ▼                     ▼
panicMode.rerouteMissed ──▶ schedule' ──▶ undo.push(snapshot)   youtube.resolveLesson
   │                          │            store.setSchedule       → cards / fallback link
   │                          ▼            store.setPanicEvent
   │                     PanicEvent ──────────────────────────▶ PanicBanner
   │                                                              (Undo → undo.pop)
   │
   │  AssistantDrawer ──▶ notes[topicId] ──▶ ai.generate / local services
   │                          │                                    │
   │                          ▼                                    ▼
   │                     summarize/flashcards/qa ──▶ "Schedule Light Review"
   │                                                    └─▶ reviewInsert ──▶ schedule'
   │
   └── Settings: keys, peakEnergy, heavyCap ──▶ store.settings ──▶ regenerate on change
```

---

## 8. Security, Privacy & Performance Risks

### 8.1 Security

| Risk | Mitigation |
|---|---|
| **XSS via saved notes** | Notes are plain text rendered only through React text interpolation — `dangerouslySetInnerHTML` is banned by convention/lint. If markdown rendering is added later, it requires a sanitizer (DOMPurify) — flagged as a future gate. LLM/YouTube-returned strings are likewise treated as untrusted text. |
| **API key exposure** | Keys in `localStorage` are readable by any script on the origin — acceptable for free-tier keys (low blast radius) but: masked inputs, never logged, never sent anywhere except the provider's own endpoint, Settings copy explicitly states "stored only in this browser." Keys never touch a backend (there is none) and never appear in `.ics`/JSON exports? — **decision needed:** export should include keys for portability vs. exclude for safety. Recommend: exclude by default, optional checkbox. |
| **Prompt injection via notes** | User's own notes are the corpus — self-injection is low risk. YouTube titles/curated data are static. LLM prompts should still wrap note content in delimiters and cap length. |
| **Supply chain** | Minimal deps (zustand, zod, ics, lucide-react, date-fns?). Pin versions, no floating ranges, prefer packages published >7 days. No AI/YouTube SDKs (raw fetch). |

### 8.2 Privacy

- **Zero telemetry** — no analytics, no error reporting SDK. Errors surface as toasts only.
- **Data never leaves the device** except: (a) YouTube API/search link clicks, (b) optional LLM calls containing *only the prompt the user triggered* (note: prompts include note text — Settings must disclose "your notes are sent to Gemini/Groq when you use AI features").
- JSON export contains the full vault — warn users it includes notes (and keys, per decision above).

### 8.3 Correctness risks

| Risk | Mitigation |
|---|---|
| **Circular prerequisites** | Defense in depth: (1) `PrerequisitePicker` filters out descendants of the task being edited (uses `dag.ancestorsOf`); (2) `dag.detectCycle` validates on every mutation; (3) `topoSort` throws a typed `CycleError` rather than looping — generation surfaces a user-facing error. Property tests generate random graphs incl. cyclic attempts. |
| **UTC date-shift bugs** | `new Date("2026-12-18")` parses as UTC → renders as Dec 17 in negative-offset timezones. Rule: dates are `YYYY-MM-DD` strings end-to-end; `dates.ts` is the only parser (splits the string, constructs `new Date(y, m-1, d)` = local). `.ics` emits `VALUE=DATE:20261218` (all-day, timezone-free). Tests run assertions in a non-UTC TZ (e.g., `TZ=America/New_York` in CI) to catch regressions. |
| **DST / week boundaries** | Schedule bins by local calendar date only; no time-of-day math anywhere. `startOfWeek` uses `getDay()` (local), not UTC arithmetic. |
| **Corrupted localStorage** | Quarantine-and-reset flow (§4.1) — never crash on load; corruption is survivable and recoverable. |
| **localStorage quota** | `setItem` wrapped; `QuotaExceededError` → toast + prompt to export. Notes vault is the growth vector — monitor size in dev. |
| **Undo stack integrity** | Snapshots deep-cloned at push time (schedule objects are small — ≤200 blocks); cap 20 prevents unbounded growth; cleared on regeneration so stale snapshots can't resurrect deleted tasks. |

### 8.4 Performance

- Schedule generation is O(V+E) topo sort + greedy bin packing — trivially <100ms at 200 tasks; runs in a `useMemo`/effect only when `tasks`/`settings` change, never per-render.
- Zustand selectors are granular (`useStore(s => s.schedule)`) — checkbox toggles re-render only affected components.
- YouTube/LLM calls are user-triggered, never on load; in-memory caches prevent repeat calls within a session.
- Bundle: React+Zustand+Tailwind runtime ≈ ~120KB gz — fine for demo contexts; `vite-plugin-pwa` precaches for offline reloads.

### 8.5 Demo-day reliability checklist (callouts)

- Golden-path Playwright spec runs the exact judge flow: Sample → schedule → panic → undo → `.ics` export.
- All API features have a visible "Local mode" indicator so a dead venue Wi-Fi degrades gracefully, not confusingly.
- Sample data generator uses `dates.ts` relative-to-today — never hardcoded dates (PRD requirement).
- First-load has zero network calls; fonts are system stack or bundled.

---

## 9. Open Design Decisions

1. **API keys in JSON export** — include (portability) vs. exclude (safety)? Recommend exclude-by-default with opt-in checkbox.
2. **Schedule persistence granularity** — persist full `Schedule` (chosen) vs. persist panic events and re-derive. Chosen approach is simpler and makes Undo trivial; revisit only if schedule shape churns.
3. **`compromise` NLP lib** — defer; ship hand-rolled summarizer first, add only if demo-quality disappoints.
