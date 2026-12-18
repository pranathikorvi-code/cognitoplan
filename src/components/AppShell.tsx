import { BrainCircuit, GraduationCap, Settings } from "lucide-react";
import { ThemeToggle } from "./ThemeToggle";
import { SummaryBar } from "./SummaryBar";
import { SettingsBar } from "./SettingsBar";
import { SettingsModal } from "./SettingsModal";
import { PanicBanner } from "./PanicBanner";
import { VideoDrawer } from "./VideoDrawer";
import { AssistantDrawer } from "./assistant/AssistantDrawer";
import { PomodoroModal } from "./timer/PomodoroModal";
import { TaskForm } from "./TaskForm";
import { TaskList } from "./TaskList";
import { ScheduleView } from "./ScheduleView";
import { useStore } from "../state/store";

export function AppShell() {
  const openSettings = useStore((s) => s.openSettings);
  const openAssistant = useStore((s) => s.openAssistant);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120]">
      {/* Ambient glow (dark mode only) */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 hidden dark:block"
        style={{
          background:
            "radial-gradient(60rem 30rem at 15% -10%, rgba(99,102,241,0.12), transparent 60%), radial-gradient(50rem 25rem at 90% 0%, rgba(16,185,129,0.08), transparent 60%)",
        }}
      />

      {/* Light-mode ambient wash */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 dark:hidden"
        style={{
          background:
            "radial-gradient(60rem 30rem at 15% -10%, rgba(99,102,241,0.06), transparent 60%), radial-gradient(50rem 25rem at 90% 0%, rgba(16,185,129,0.05), transparent 60%)",
        }}
      />

      <div className="relative mx-auto max-w-6xl px-4 py-6">
        <header className="mb-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm dark:border-white/10 dark:bg-white/[0.05] dark:shadow-none dark:backdrop-blur-xl">
              <BrainCircuit className="text-indigo-500 dark:text-indigo-300" size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                CognitoPlan
              </h1>
              <p className="text-xs text-slate-500 dark:text-white/40">
                Cognitive-load-aware study scheduling · runs entirely in your browser
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              onClick={() => openAssistant(null, "vault")}
              className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20"
            >
              <GraduationCap size={14} />
              Assistant
            </button>
            <button
              onClick={openSettings}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 hover:text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:text-white/60 dark:shadow-none dark:hover:bg-white/[0.08] dark:hover:text-white"
              aria-label="Open settings"
            >
              <Settings size={14} />
              Settings
            </button>
          </div>
        </header>

        <SummaryBar />

        <div className="mt-4">
          <SettingsBar />
        </div>

        <div className="mt-4">
          <PanicBanner />
        </div>

        <main className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-5">
          <div className="space-y-6 lg:col-span-2">
            <TaskForm />
            <TaskList />
          </div>
          <div className="lg:col-span-3">
            <ScheduleView />
          </div>
        </main>

        <footer className="mt-8 text-center text-xs text-slate-400 dark:text-white/25">
          No account · No backend · Your data never leaves this browser
        </footer>
      </div>

      <VideoDrawer />
      <SettingsModal />
      <AssistantDrawer />
      <PomodoroModal />
    </div>
  );
}
