import { Sunrise, Sun, MoonStar, Settings2 } from "lucide-react";
import { useStore } from "../state/store";
import { loadPlacement } from "../engine/energy";
import { cn } from "../lib/cn";
import type { PeakEnergy } from "../services/schema";

const PEAK_OPTIONS: { value: PeakEnergy; label: string; icon: typeof Sunrise }[] = [
  { value: "morning", label: "Morning", icon: Sunrise },
  { value: "afternoon", label: "Afternoon", icon: Sun },
  { value: "night", label: "Night", icon: MoonStar },
];

export function SettingsBar() {
  const settings = useStore((s) => s.settings);
  const setSettings = useStore((s) => s.setSettings);

  return (
    <div className="glass flex flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
      <div className="flex items-center gap-2 text-slate-500 dark:text-white/50">
        <Settings2 size={15} />
        <span className="text-xs font-semibold uppercase tracking-wide">
          Energy Profile
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-white/40">Peak focus</span>
        <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-white/[0.03]">
          {PEAK_OPTIONS.map((o) => {
            const Icon = o.icon;
            const active = settings.peakEnergy === o.value;
            return (
              <button
                key={o.value}
                onClick={() => setSettings({ peakEnergy: o.value })}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition",
                  active
                    ? "bg-indigo-500 text-white shadow dark:bg-indigo-500/80"
                    : "bg-white text-slate-700 shadow-sm hover:bg-slate-50 dark:bg-white/[0.04] dark:text-white/50 dark:hover:bg-white/[0.06] dark:hover:text-white/80"
                )}
                aria-pressed={active}
              >
                <Icon size={13} />
                {o.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <label
          htmlFor="heavy-cap"
          className="text-xs text-slate-500 dark:text-white/40"
          title="Caps tough sessions per day to prevent burnout"
        >
          Max Heavy / Day
        </label>
        <select
          id="heavy-cap"
          value={settings.heavyCapPerDay}
          onChange={(e) =>
            setSettings({ heavyCapPerDay: Number(e.target.value) })
          }
          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200"
        >
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </div>

      <p className="ml-auto hidden text-[11px] text-slate-400 dark:text-white/30 md:block">
        {(["heavy", "medium", "light"] as const)
          .map((load) => {
            const p = loadPlacement(settings.peakEnergy, load);
            return `${load[0].toUpperCase() + load.slice(1)} → ${p.name} (${p.time})`;
          })
          .join(" · ")}
      </p>
    </div>
  );
}
