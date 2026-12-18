import {
  ArrowRight,
  BrainCircuit,
  CalendarDays,
  Flame,
  GraduationCap,
  Play,
  Timer,
  Youtube,
  Zap,
} from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";

/**
 * Landing page — introduces CognitoPlan and gates entry behind "Get Started".
 * Visuals are pure CSS/SVG mockups so nothing depends on external images.
 */
export function LandingPage({ onEnter }: { onEnter: () => void }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      {/* Ambient wash (matches app shell) */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            "radial-gradient(60rem 30rem at 15% -10%, rgba(99,102,241,0.08), transparent 60%), radial-gradient(50rem 25rem at 90% 0%, rgba(16,185,129,0.05), transparent 60%)",
        }}
      />

      {/* Nav */}
      <header className="relative mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm dark:border-white/10 dark:bg-white/[0.05] dark:shadow-none">
            <BrainCircuit className="text-indigo-500 dark:text-indigo-300" size={20} />
          </div>
          <span className="text-base font-bold tracking-tight">CognitoPlan</span>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <button
            onClick={onEnter}
            className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-600 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
          >
            Get Started
          </button>
        </div>
      </header>

      {/* Hero */}
      <section className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-16 pt-10 lg:grid-cols-2 lg:items-center lg:pt-16">
        <div>
          <p className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200">
            <Zap size={11} />
            100% in your browser · no account · no backend
          </p>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Study smarter,{" "}
            <span className="bg-gradient-to-r from-indigo-500 to-emerald-500 bg-clip-text text-transparent">
              not longer.
            </span>
          </h1>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-slate-600 dark:text-white/60 sm:text-base">
            CognitoPlan turns your syllabus and exam dates into a
            cognitive-load-aware study schedule. It knows which topics are
            Heavy, Medium, or Light — and places each session in your peak
            energy window, protects prerequisite order, and reroutes
            automatically when life happens.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={onEnter}
              className="group flex items-center gap-2 rounded-2xl bg-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-600 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
            >
              Get Started
              <ArrowRight
                size={16}
                className="transition-transform group-hover:translate-x-0.5"
              />
            </button>
            <a
              href="mailto:support@cognitoplan.app"
              className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/[0.04] dark:text-white/70 dark:hover:bg-white/10"
            >
              Contact support
            </a>
          </div>
          <p className="mt-4 text-[11px] text-slate-400 dark:text-white/30">
            Free forever · Your data never leaves this device
          </p>
        </div>

        {/* Dashboard mockup visual */}
        <div className="relative">
          <div className="absolute -inset-4 rounded-3xl bg-gradient-to-br from-indigo-500/10 to-emerald-500/10 blur-2xl" />
          <div className="glass-strong relative space-y-3 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
                Your week, planned
              </span>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                Burnout risk: Low
              </span>
            </div>
            {[
              {
                time: "09:00",
                title: "Integration by Parts",
                meta: "Calculus · heavy · Peak window",
                cls: "border-rose-200 border-l-4 border-l-rose-500 bg-rose-50 dark:border-red-400/40 dark:border-l-0 dark:bg-red-500/10",
                badge: "Heavy",
              },
              {
                time: "14:00",
                title: "Cellular Respiration",
                meta: "Biology · medium · Mid window",
                cls: "border-blue-200 border-l-4 border-l-blue-500 bg-blue-50 dark:border-blue-400/40 dark:border-l-0 dark:bg-blue-500/10",
                badge: "Medium",
              },
              {
                time: "20:00",
                title: "Flashcard review",
                meta: "History · light · Low window",
                cls: "border-emerald-200 border-l-4 border-l-emerald-500 bg-emerald-50 dark:border-emerald-400/40 dark:border-l-0 dark:bg-emerald-500/10",
                badge: "Light",
              },
            ].map((b) => (
              <div
                key={b.time}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${b.cls}`}
              >
                <span className="w-11 text-xs tabular-nums text-slate-500 dark:text-white/50">
                  {b.time}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {b.title}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-white/40">
                    {b.meta}
                  </div>
                </div>
                <span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600 dark:bg-white/10 dark:text-white/60">
                  {b.badge}
                </span>
              </div>
            ))}
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-white/40">
              <Flame size={12} className="text-red-400" />
              Panic Mode rerouted 2 sessions around a missed class — prerequisites stayed in order.
            </div>
          </div>
        </div>
      </section>

      {/* Feature grid */}
      <section className="relative mx-auto max-w-6xl px-4 pb-20">
        <h2 className="mb-8 text-center text-2xl font-bold tracking-tight">
          Everything a study plan needs
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[
            {
              icon: CalendarDays,
              title: "Energy-aware scheduling",
              body: "Heavy topics land in your peak window (Morning / Afternoon / Night), reviews in low-energy slots — with prerequisite order guaranteed.",
            },
            {
              icon: Zap,
              title: "Panic Mode",
              body: "Missed a session? One click re-routes the week, compresses a Light review, and Undo restores everything.",
            },
            {
              icon: Youtube,
              title: "Lesson recommendations",
              body: "Curated top-channel videos plus smart YouTube searches for every topic — pin your own links too.",
            },
            {
              icon: GraduationCap,
              title: "AI Study Assistant",
              body: "Upload notes (.pdf/.txt/.md), get summaries, flashcards, Q&A, and 2-minute crash briefs — offline AI included.",
            },
            {
              icon: Timer,
              title: "Pomodoro focus timer",
              body: "Built-in focus sessions tied to each scheduled block, so planning turns into doing.",
            },
            {
              icon: Play,
              title: "Zero setup, zero tracking",
              body: "No sign-up, no server. Export .ics to your calendar, back up to JSON, and your data never leaves the browser.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="glass rounded-2xl p-5 transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="mb-3 inline-flex rounded-xl border border-indigo-200 bg-indigo-50 p-2 text-indigo-600 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-300">
                <f.icon size={18} />
              </div>
              <h3 className="mb-1.5 text-sm font-semibold">{f.title}</h3>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-white/50">
                {f.body}
              </p>
            </div>
          ))}
        </div>

        {/* Final CTA */}
        <div className="glass-strong mt-14 flex flex-col items-center gap-4 p-8 text-center">
          <h2 className="text-2xl font-bold tracking-tight">
            Ready to plan your exam week?
          </h2>
          <p className="max-w-md text-sm text-slate-500 dark:text-white/50">
            Add your syllabus, pick your peak energy, and let CognitoPlan build
            the schedule — in seconds, right here in your browser.
          </p>
          <button
            onClick={onEnter}
            className="group flex items-center gap-2 rounded-2xl bg-indigo-500 px-7 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-600 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
          >
            Get Started
            <ArrowRight
              size={16}
              className="transition-transform group-hover:translate-x-0.5"
            />
          </button>
        </div>
      </section>

      <footer className="relative border-t border-slate-200 py-6 text-center text-[11px] text-slate-400 dark:border-white/10 dark:text-white/30">
        Questions or feedback?{" "}
        <a
          href="mailto:support@cognitoplan.app"
          className="font-medium text-indigo-500 underline-offset-2 transition hover:text-indigo-600 hover:underline dark:text-indigo-300 dark:hover:text-indigo-200"
        >
          support@cognitoplan.app
        </a>
      </footer>
    </div>
  );
}
