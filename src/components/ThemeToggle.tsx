import { Moon, Sun } from "lucide-react";
import { useTheme } from "../theme";
import { cn } from "../lib/cn";

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const isDark = theme === "dark";

  return (
    <button
      onClick={toggle}
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Light mode" : "Dark mode"}
      className={cn(
        "relative flex h-8 w-14 items-center rounded-full border px-1 transition-colors duration-300",
        isDark
          ? "border-indigo-400/40 bg-indigo-500/20"
          : "border-slate-300 bg-slate-200"
      )}
    >
      <span
        className={cn(
          "flex h-6 w-6 items-center justify-center rounded-full shadow transition-all duration-300",
          isDark
            ? "translate-x-6 bg-indigo-500 text-white"
            : "translate-x-0 bg-white text-amber-500"
        )}
      >
        {isDark ? <Moon size={13} /> : <Sun size={13} />}
      </span>
    </button>
  );
}
