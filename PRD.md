# CognitoPlan — Product Requirements Document

**Status:** Draft v1.0
**Date:** 2026-12-18
**Platform:** Browser-based web app (React + TypeScript + Tailwind CSS), responsive desktop-first, PWA-style installable on mobile home screen. No native app in scope.
**Backend:** None. Zero login, zero server, all data in `localStorage`.
**Cost model:** Zero paid APIs required for full functionality. Optional free-tier API keys (YouTube Data API v3, Gemini, or Groq) may upgrade features but are never required.

---

## 1. Problem

Students preparing for exams face three compounding failures:

1. **Planning failure** — A syllabus with N topics, deadlines, and prerequisites doesn't map cleanly onto a calendar. Students either over-plan (unrealistic daily loads → missed sessions → guilt spiral) or under-plan (cramming the night before).
2. **Sequencing failure** — When a session is missed, students lose track of prerequisite chains. Studying "Integration" before "Calculus Basics" produces wasted effort and frustration.
3. **Burnout failure** — Flat scheduling ignores cognitive energy. Heavy concept-dense work placed at low-energy times produces poor retention and exhaustion.

Existing tools solve fragments of this (generic calendar apps, quiz apps, YouTube search) but none combine deadline-aware scheduling + prerequisite enforcement + cognitive load balancing + offline AI study aids in one zero-friction tool.

**CognitoPlan's thesis:** a study schedule is a *dependency graph + energy allocation problem*, not a to-do list. Solving it locally, in the browser, with zero setup is the differentiator.

---

## 2. Target Users

**Primary:** University and high-school students with one or more upcoming exam dates. They:

- Have a syllabus of discrete topics (10–60 items)
- Work under a fixed deadline (days to weeks out)
- Miss sessions occasionally and need recovery, not guilt
- Are price-sensitive (no subscription tolerance) and privacy-conscious (no account wall)
- Discover tools via hackathons, Product Hunt, Reddit (r/GetStudying, r/college)

**Secondary (supported but not optimized):**

- Certification/career-changers prepping for exams (AWS, CFA, bar)
- Self-learners with project deadlines (no exam date)

**Non-goals for MVP:** group study, instructor dashboards, LMS integration, mobile native apps, collaboration.

---

## 3. Core Features

### 3.1 Syllabus & Task Input

- Form to add tasks: **title, subject/topic, exam deadline (date), cognitive load (Heavy / Medium / Light), optional prerequisite task**.
- Dependency validation: circular dependencies are blocked with a clear error before save.
- Multiple exam dates supported; tasks are grouped under their exam.
- **"Load Sample Exam Week"** one-click demo: pre-populated syllabus with dates computed relative to *today* (e.g., exam in 7 days), full prerequisite chain, mixed loads — everything testable in seconds.
- All data persisted to `localStorage` automatically; JSON export/import for backup.

### 3.2 Cognitive Load & Fatigue Balancing

- **Peak energy selector** (Morning / Afternoon / Night) applied globally; per-day overrides deferred to post-MVP.
- Scheduler maps: Heavy topics → peak-energy block, Medium → mid-energy block, Light → low-energy slots (flashcards, review).
- **Heavy block cap:** max 1 Heavy block per day by default (configurable in Settings, range 1–3). Scheduler surfaces overflow as a warning rather than silently dropping tasks.
- Top summary bar (always visible): **Exam Countdown** (days until nearest exam), **Tasks Balanced** (scheduled vs. remaining), **Burnout Risk Level** (Low / Moderate / High — computed from heavy-block density, hours/day, and days remaining).

### 3.3 Prerequisite-Aware "Panic Mode"

- Each generated study block has a **"Missed Session / Panic Mode"** action.
- On trigger, the system:
  1. Identifies the missed task and walks its dependent chain (tasks that list it as a prerequisite, transitively).
  2. Finds the lowest-impact **Light** review block to compress/absorb.
  3. Re-inserts the missed task strictly **before** the earliest dependent task in the schedule, shifting intermediate blocks as needed.
  4. If no Light block exists to compress, the task is inserted at the next available slot before its earliest dependent, with a warning.
- Displays a **banner** stating what moved and why (e.g., "Calculus Basics moved ahead of Integration because Integration requires it"), with a one-click **Undo** restoring the exact prior schedule state.
- Circular re-routing is impossible by construction (validated graph + topological ordering at generation time).

### 3.4 YouTube Lesson Recommender

- Every study block and the Panic Mode catch-up banner includes a "Watch lesson" affordance.
- **Default (zero keys):** curated channel allowlist (e.g., Khan Academy, 3Blue1Brown, freeCodeCamp, MIT OpenCourseWare, CrashCourse) + view-sorted `youtube.com/results` deep links with channel branding. Subscriber badge, rating/duration pills are *displayed* from a bundled curated dataset; generic search links show "Explore on YouTube" honestly rather than fabricating ratings.
- **Optional upgrade:** user-supplied YouTube Data API v3 key enables live ranked search with real view counts/durations.
- No fabricated metrics anywhere — credibility is the feature.

### 3.5 Personal AI Study Assistant & Notes Vault

- **Slide-over drawer** (right side, accessible from any block or globally):
  - Notes per topic: text storage (formulas, takeaways, video notes).
  - **Summarize** notes → bullet cheat sheet (local extractive summarizer by default).
  - **Flashcard generator**: extracts key sentences/definitions → front/back cards.
  - **"2-minute catch-up brief"**: condensed summary for a missed topic.
  - **Q&A over stored notes + upcoming exams** (local keyword/TF-IDF retrieval over user's own notes; optional LLM key upgrades to real reasoning).
- **"Schedule Light Review"** button on generated flashcards/cheat sheets → injects a Light block into the schedule.
- **Settings:** optional free API keys — Gemini or Groq (AI), YouTube Data API v3 (video search). Keys stored locally only, clearly marked optional, with "what's sent where" disclosure.

### 3.6 Quality-of-Life Utilities

- **Pomodoro Focus Timer** modal per block (25/5 default, configurable).
- Session completion checkboxes; completed blocks feed Burnout Risk + "Tasks Balanced" counters.
- **`.ics` export** of the full schedule for any calendar app.
- **JSON backup/restore** (export/import full state including notes).

---

## 4. User Stories

**Scheduling:**

- As a student, I want to enter my syllabus with deadlines and loads so the app builds a realistic schedule instead of me guessing.
- As a student, I want heavy topics placed in my peak-energy hours so I retain more.
- As a student, I want the app to warn me when the plan is too aggressive so I don't burn out before the exam.

**Recovery:**

- As a student, when I miss a session, I want the app to fix my schedule automatically — respecting prerequisites — instead of me re-planning by hand.
- As a student, I want to undo a panic-mode re-route if I change my mind.

**Learning:**

- As a student, I want a credible video recommendation the moment I open a topic so I can start learning immediately.
- As a student, I want to store notes per topic and get cheat sheets/flashcards so review is fast before the exam.
- As a student, I want a 2-minute catch-up brief after missing a lesson so I don't fall behind.

**Trust & access:**

- As a privacy-conscious student, I want the app to work with zero login and zero API keys.
- As a judge/demo user, I want a one-click sample exam week so I can evaluate everything instantly.

---

## 5. Requirements

### Functional

| ID | Requirement | Priority |
|----|-------------|----------|
| F1 | Task CRUD: title, subject, deadline, load (H/M/L), optional prerequisite | Must |
| F2 | Circular dependency detection and blocking | Must |
| F3 | Schedule generation: weekly view, load→energy mapping, heavy cap | Must |
| F4 | Peak energy selector (Morning/Afternoon/Night) | Must |
| F5 | Summary bar: countdown, balanced count, burnout risk | Must |
| F6 | Panic Mode re-routing with prerequisite awareness + banner + Undo | Must |
| F7 | YouTube recommendations per block + catch-up banner (keyless default) | Must |
| F8 | Notes vault per topic + local summarizer + flashcards | Must |
| F9 | Optional API keys (YouTube, Gemini/Groq) in Settings | Should |
| F10 | Pomodoro timer, completion checkboxes | Should |
| F11 | `.ics` export, JSON backup/restore | Must |
| F12 | Sample Exam Week demo loader | Must |

### Non-functional

- **N1** Fully functional offline/first-load with no network (except optional YouTube links/API calls). App shell must not depend on CDN APIs at runtime beyond Tailwind build assets.
- **N2** All state in `localStorage`; schema versioned for forward-compat migration.
- **N3** Dark mode default; clean, high-contrast, readable typography.
- **N4** Schedule generation < 100ms for ≤ 200 tasks on mid-range hardware.
- **N5** No fabricated data: ratings/subscriber badges only shown when sourced from curated dataset or live API.
- **N6** Accessibility: keyboard-navigable drawer/modals, sufficient contrast, screen-reader labels on icon actions.

### Technical

- React + TypeScript + Vite, Tailwind CSS, no backend.
- Scheduling engine: topological sort over prerequisite DAG → day-bin packing with energy-slot constraints → Panic Mode as a graph-repair operation on the same DAG.
- Local summarizer: extractive (frequency + position scoring); flashcards via sentence segmentation + keyword extraction.
- Q&A: TF-IDF-ish retrieval over notes → cited answers; optional LLM call only when key configured.
- `localStorage` schema versioned; `.ics` generation via RFC 5545-compliant serializer (hand-rolled, no dep needed).

---

## 6. Edge Cases

1. **Circular prerequisites** — blocked at input; also defended at generation time (topological sort failure → user-facing error, never infinite loop).
2. **Missed session with no Light block to compress** — insert before earliest dependent at nearest feasible slot; banner explains degradation.
3. **Missed session on the last day / no remaining slots** — warn that schedule is infeasible; offer to extend exam date or drop lowest-priority tasks.
4. **Prerequisite scheduled on same day as dependent** — allowed but flagged "tight"; ideally separated by ≥1 slot.
5. **Exam date in the past / today** — countdown shows "Exam today/overdue"; scheduler warns plan is compressed.
6. **More Heavy tasks than heavy slots** — cap enforcement produces visible overflow warning; user can raise cap in Settings.
7. **Undo after subsequent edits** — Undo stack restores snapshot; subsequent Panic Mode triggers push new snapshots (stack capped at e.g. 20).
8. **Zero tasks / zero exams** — empty state with Sample loader CTA.
9. **Notes vault empty** — Q&A and summarize disabled with guidance, not errors.
10. **API key invalid/expired** — graceful fallback to keyless mode with a non-blocking notice.
11. **localStorage quota exceeded** — catch write errors, surface "backup recommended" state; JSON export still works.
12. **Time zones / DST** — schedule uses local dates only; no time-of-day precision needed for `.ics` (all-day events).
13. **Duplicate task titles** — allowed; internal IDs are UUIDs, titles only for display.
14. **Student changes peak energy mid-plan** — regenerates schedule; Panic Mode undo history cleared (documented behavior).

---

## 7. MVP Scope

**In scope (v1.0):**

- Everything in §3.1–§3.6 and F1–F12, N1–N6.
- Single-user, single-device (browser).
- English UI only.

**Explicitly out of scope for MVP:**

- Accounts, sync, cloud backup
- Native mobile apps / full offline service worker (PWA installable shell OK; offline guarantee = all logic local anyway)
- Collaborative/group features, sharing links
- LMS/calendar bidirectional sync (export only)
- Per-task time-of-day customization beyond load→energy mapping
- Multi-language UI
- Real-time video playback/embed (links out to YouTube only)
- Analytics/telemetry (none — privacy-first)

**Success criteria for MVP:**

- A judge can click "Load Sample Exam Week" and be using every feature within 60 seconds.
- A student can go from blank state → scheduled week → survive one missed session via Panic Mode → export `.ics`, all without leaving the app or creating an account.
- Zero required network calls; optional API keys never block any feature.

---

## 8. Open Questions (post-MVP backlog)

- Per-task custom time slots / manual drag-and-drop schedule editing?
- Spaced-repetition scheduling for flashcards (SM-2) vs. simple review blocks?
- Should Burnout Risk be user-tunable (aggressiveness slider)?
- Podcast/audio catch-up briefs for commute study?
