import { useEffect, useState } from "react";
import { Check, Copy, Mail, X } from "lucide-react";
import { subscribeDemoMail, type DemoMail } from "../engine/mailService";

/**
 * "Demo Mail Preview" — shows the latest composed email when no EmailJS
 * keys are configured (or a live send fails). Never blocks the app.
 */
export function DemoMailHost() {
  const [mail, setMail] = useState<DemoMail | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => subscribeDemoMail(setMail), []);

  if (!mail) return null;

  const copyCode = async () => {
    if (!mail.code) return;
    try {
      await navigator.clipboard.writeText(mail.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable — user can select the code manually
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        onClick={() => setMail(null)}
        aria-hidden
      />
      <div
        role="dialog"
        aria-label="Demo mail preview"
        className="glass-strong relative w-full max-w-md p-5"
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-300">
            <Mail size={16} />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Demo Mail Preview
              </h2>
              <p className="text-[10px] uppercase tracking-wide text-slate-400 dark:text-white/35">
                {mail.delivered === "live" ? "sent" : "not delivered — demo mode"}
              </p>
            </div>
          </div>
          <button
            onClick={() => setMail(null)}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Close mail preview"
          >
            <X size={16} />
          </button>
        </div>

        <dl className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 font-semibold text-slate-500 dark:text-white/50">To</dt>
            <dd className="truncate text-slate-800 dark:text-slate-200">{mail.to}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 font-semibold text-slate-500 dark:text-white/50">Subject</dt>
            <dd className="text-slate-800 dark:text-slate-200">{mail.subject}</dd>
          </div>
          {mail.code && (
            <div className="flex items-center gap-2">
              <dt className="w-14 shrink-0 font-semibold text-slate-500 dark:text-white/50">
                {mail.subject.toLowerCase().includes("reset") ? "Reset code" : "Code"}
              </dt>
              <dd className="flex items-center gap-2">
                <code className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-mono text-sm font-bold tracking-[0.3em] text-indigo-700 dark:border-indigo-400/30 dark:bg-white/10 dark:text-indigo-200">
                  {mail.code}
                </code>
                <button
                  onClick={copyCode}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/[0.06] dark:text-white/70 dark:hover:bg-white/10"
                >
                  {copied ? <Check size={11} /> : <Copy size={11} />}
                  {copied ? "Copied" : "Copy Code"}
                </button>
              </dd>
            </div>
          )}
        </dl>

        <pre className="mt-3 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-3 font-sans text-xs leading-relaxed text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300">
          {mail.body}
        </pre>

        {mail.liveError && (
          <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-300/80">
            Live send failed ({mail.liveError}) — showing preview instead.
          </p>
        )}

        <div className="mt-4 flex items-center justify-between gap-2">
          <p className="text-[10px] text-slate-400 dark:text-white/30">
            Add free EmailJS keys in Settings → Email Delivery for real inbox delivery.
          </p>
          <a
            href={`mailto:${encodeURIComponent(mail.to)}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`}
            className="shrink-0 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-[11px] font-medium text-indigo-700 transition hover:bg-indigo-100 dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200 dark:hover:bg-indigo-500/20"
          >
            Open in mail app
          </a>
        </div>
      </div>
    </div>
  );
}
