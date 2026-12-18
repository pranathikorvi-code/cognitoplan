import { useEffect, useState } from "react";
import { NotebookPen, Sparkles, X } from "lucide-react";
import { useStore } from "../../state/store";
import { VaultPanel } from "./VaultPanel";
import { AssistantPanel } from "./AssistantPanel";
import { cn } from "../../lib/cn";

export function AssistantDrawer() {
  const open = useStore((s) => s.assistantOpen);
  const tab = useStore((s) => s.assistantTab);
  const topicId = useStore((s) => s.assistantTopicId);
  const topics = useStore((s) => s.topics);
  const close = useStore((s) => s.closeAssistant);
  const [localTab, setLocalTab] = useState<"vault" | "assistant">("vault");

  // Sync local tab whenever the drawer is (re)opened with a requested tab.
  useEffect(() => {
    if (open) setLocalTab(tab);
  }, [open, tab]);
  const activeTab = localTab;
  const setTab = (t: "vault" | "assistant") => setLocalTab(t);

  if (!open) return null;

  const topic = topics.find((t) => t.id === topicId) ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
      onClick={close}
      role="presentation"
    >
      <aside
        role="dialog"
        aria-label="AI Study Assistant"
        onClick={(e) => e.stopPropagation()}
        className="relative flex h-full w-full max-w-[440px] flex-col overflow-y-auto overflow-x-hidden border-l border-slate-200 bg-white p-5 text-slate-900 shadow-2xl dark:border-white/10 dark:bg-slate-900 dark:text-slate-100"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-300">
              <Sparkles size={17} />
              <span className="text-xs font-bold uppercase tracking-wide">
                Study Assistant
              </span>
            </div>
            <h2 className="mt-0.5 text-base font-semibold text-slate-900 dark:text-white">
              Notes Vault & AI
            </h2>
            {topic && (
              <p className="text-xs text-slate-500 dark:text-white/40">
                Context: {topic.subject} — {topic.title}
              </p>
            )}
          </div>
          <button
            onClick={close}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Close assistant"
          >
            <X size={17} />
          </button>
        </div>

        <div className="mb-4 flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-white/[0.03]">
          {(
            [
              { id: "vault", label: "Vault", icon: NotebookPen },
              { id: "assistant", label: "AI Assistant", icon: Sparkles },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  activeTab === t.id
                    ? "bg-indigo-500 text-white dark:bg-indigo-500/80"
                    : "text-slate-500 hover:text-slate-700 dark:text-white/50 dark:hover:text-white/80"
                )}
              >
                <Icon size={13} />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="min-h-0 flex-1">
          {activeTab === "vault" ? <VaultPanel /> : <AssistantPanel />}
        </div>
      </aside>
    </div>
  );
}
