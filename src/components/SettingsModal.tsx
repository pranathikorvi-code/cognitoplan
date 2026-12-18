import { useRef, useState } from "react";
import { DatabaseBackup, Download, KeyRound, Mail, ShieldCheck, Trash2, Upload, UserCircle2, X } from "lucide-react";
import { useStore } from "../state/store";
import { exportBackup, parseBackup, downloadJson } from "../services/backup";
import {
  getAccount,
  getSession,
  signOut,
  GUEST_SESSION,
} from "../services/auth";
import {
  getEmailJsConfig,
  saveEmailJsConfig,
  type EmailJsConfig,
} from "../engine/mailService";
import type { PersistedState } from "../services/schema";

export function SettingsModal() {
  const open = useStore((s) => s.settingsOpen);
  const close = useStore((s) => s.closeSettings);
  const apiKey = useStore((s) => s.settings.youtubeApiKey);
  const aiProvider = useStore((s) => s.settings.aiProvider);
  const llmKey = useStore((s) => s.settings.llmApiKey);
  const setSettings = useStore((s) => s.setSettings);
  const replaceAll = useStore((s) => s.replaceAll);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const [draft, setDraft] = useState(apiKey ?? "");
  const [llmDraft, setLlmDraft] = useState(llmKey ?? "");
  const [saved, setSaved] = useState(false);

  // EmailJS delivery (optional) — separate localStorage key, no schema change.
  const [emailCfg, setEmailCfg] = useState<EmailJsConfig | null>(() =>
    getEmailJsConfig()
  );
  const [emailDraft, setEmailDraft] = useState<EmailJsConfig>(
    () => getEmailJsConfig() ?? { serviceId: "", templateId: "", publicKey: "" }
  );
  const [emailSaved, setEmailSaved] = useState(false);
  const account = getAccount();
  const session = getSession();

  if (!open) return null;

  const save = () => {
    setSettings({
      youtubeApiKey: draft.trim() || null,
      llmApiKey: llmDraft.trim() || null,
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const saveEmail = () => {
    const cfg: EmailJsConfig = {
      serviceId: emailDraft.serviceId.trim(),
      templateId: emailDraft.templateId.trim(),
      publicKey: emailDraft.publicKey.trim(),
    };
    const complete = cfg.serviceId && cfg.templateId && cfg.publicKey;
    saveEmailJsConfig(complete ? cfg : null);
    setEmailCfg(complete ? cfg : null);
    setEmailSaved(true);
    setTimeout(() => setEmailSaved(false), 2000);
  };

  const doExport = () => {
    const state: PersistedState = {
      topics: useStore.getState().topics,
      blocks: useStore.getState().blocks,
      recommendations: useStore.getState().recommendations,
      notes: useStore.getState().notes,
      flashcards: useStore.getState().flashcards,
      banner: useStore.getState().banner,
      undoStack: useStore.getState().undoStack,
      settings: useStore.getState().settings,
    };
    downloadJson(exportBackup(state), "cognitoplan-backup.json");
  };

  const doImport = async (file: File) => {
    setImportError(null);
    const text = await file.text();
    const res = parseBackup(text);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    const counts = {
      topics: res.state.topics.length,
      notes: res.state.notes.length,
    };
    const proceed = window.confirm(
      `Restore backup? This will REPLACE all current data with ${counts.topics} topics and ${counts.notes} notes from the file.`
    );
    if (!proceed) return;
    replaceAll(res.state);
    close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={close}
        aria-hidden
      />
      <div
        role="dialog"
        aria-label="Settings"
        className="glass-strong relative w-full max-w-md p-6"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <KeyRound size={17} className="text-indigo-500 dark:text-indigo-300" />
            Settings
          </h2>
          <button
            onClick={close}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:text-white/40 dark:hover:bg-white/10 dark:hover:text-white"
            aria-label="Close settings"
          >
            <X size={17} />
          </button>
        </div>

        <label
          htmlFor="yt-key"
          className="mb-1 block text-xs font-medium text-slate-600 dark:text-white/60"
        >
          YouTube Data API v3 key{" "}
          <span className="text-slate-400 dark:text-white/30">(optional, free)</span>
        </label>
        <input
          id="yt-key"
          type="password"
          autoComplete="off"
          placeholder="AIza…"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setSaved(false);
          }}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-white/25"
        />
        <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-white/35">
          Stored only in this browser's localStorage — never sent anywhere
          except googleapis.com. Without a key, CognitoPlan uses curated
          educator channels and view-sorted YouTube search. Get a free key at
          console.cloud.google.com → YouTube Data API v3.
        </p>

        {/* AI provider */}
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-white/10">
          <label
            htmlFor="ai-provider"
            className="mb-1 block text-xs font-medium text-slate-600 dark:text-white/60"
          >
            AI engine{" "}
            <span className="text-slate-400 dark:text-white/30">(optional upgrade — local AI always works)</span>
          </label>
          <select
            id="ai-provider"
            value={aiProvider}
            onChange={(e) =>
              setSettings({
                aiProvider: e.target.value as typeof aiProvider,
              })
            }
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-400 dark:border-white/10 dark:bg-[#0B1120] dark:text-slate-200"
          >
            <option value="local">Local only (offline extractive AI)</option>
            <option value="gemini">Google Gemini (free key)</option>
            <option value="groq">Groq (free key, fast)</option>
          </select>

          {aiProvider !== "local" && (
            <>
              <input
                type="password"
                autoComplete="off"
                placeholder={
                  aiProvider === "gemini"
                    ? "Gemini API key (AIza…)"
                    : "Groq API key (gsk_…)"
                }
                value={llmDraft}
                onChange={(e) => {
                  setLlmDraft(e.target.value);
                  setSaved(false);
                }}
                className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-white/25"
                aria-label="LLM API key"
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-white/35">
                Your notes are sent to {aiProvider === "gemini" ? "Google" : "Groq"}{" "}
                only when you use AI features. On any error, CognitoPlan
                automatically falls back to offline local AI.
              </p>
              {llmKey && (
                <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-300/70">
                  A saved LLM key exists — make sure the provider above matches
                  where the key came from.
                </p>
              )}
            </>
          )}
          {aiProvider === "local" && llmKey && (
            <p className="mt-2 text-[11px] text-amber-600 dark:text-amber-300/70">
              A saved LLM key exists but the provider is set to Local — it
              won't be used.
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <button
            onClick={save}
            className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-600 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
          >
            {saved ? "Saved ✓" : "Save key"}
          </button>
          {apiKey && (
            <button
              onClick={() => {
                setDraft("");
                setSettings({ youtubeApiKey: null });
              }}
              className="flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-600 transition hover:bg-slate-50 dark:border-white/15 dark:text-white/60 dark:hover:bg-white/10"
            >
              <Trash2 size={12} />
              Clear
            </button>
          )}
        </div>

        {/* Backup & restore */}
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-white/10">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
            <DatabaseBackup size={13} className="text-sky-500 dark:text-sky-300" />
            Backup &amp; Restore
          </h3>
          <div className="flex gap-2">
            <button
              onClick={doExport}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/[0.05] dark:text-white/70 dark:shadow-none dark:hover:bg-white/10"
            >
              <Download size={13} />
              Export JSON
            </button>
            <button
              onClick={() => fileRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 dark:border-white/15 dark:bg-white/[0.05] dark:text-white/70 dark:shadow-none dark:hover:bg-white/10"
            >
              <Upload size={13} />
              Import JSON
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void doImport(f);
                e.target.value = "";
              }}
            />
          </div>
          {importError && (
            <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200">
              {importError}
            </p>
          )}
          <p className="mt-1.5 text-[11px] text-slate-500 dark:text-white/35">
            Exports include your syllabus, schedule state, notes, flashcards,
            and settings. Imports are validated before anything is overwritten.
          </p>
        </div>

        {/* Email delivery (optional EmailJS) */}
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-white/10">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
            <Mail size={13} className="text-indigo-500 dark:text-indigo-300" />
            Email Delivery{" "}
            <span className="font-normal normal-case text-slate-400 dark:text-white/30">
              (free EmailJS, optional)
            </span>
          </h3>
          <div className="space-y-2">
            {(
              [
                ["serviceId", "Service ID", "email"],
                ["templateId", "Template ID", "template_xxx"],
                ["publicKey", "Public key", "your_public_key"],
              ] as const
            ).map(([key, label, ph]) => (
              <input
                key={key}
                type="password"
                autoComplete="off"
                placeholder={ph}
                aria-label={label}
                value={emailDraft[key]}
                onChange={(e) => {
                  setEmailDraft((d) => ({ ...d, [key]: e.target.value }));
                  setEmailSaved(false);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 placeholder-slate-400 outline-none transition focus:border-indigo-400 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder-white/25"
              />
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2">
            <button
              onClick={saveEmail}
              className="rounded-xl bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600 dark:bg-indigo-500/80 dark:hover:bg-indigo-500"
            >
              {emailSaved ? "Saved ✓" : "Save email settings"}
            </button>
            {emailCfg && (
              <button
                onClick={() => {
                  saveEmailJsConfig(null);
                  setEmailCfg(null);
                  setEmailDraft({ serviceId: "", templateId: "", publicKey: "" });
                }}
                className="flex items-center gap-1 rounded-xl border border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-600 transition hover:bg-slate-50 dark:border-white/15 dark:text-white/60 dark:hover:bg-white/10"
              >
                <Trash2 size={11} />
                Disable
              </button>
            )}
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-white/35">
            {emailCfg
              ? "Live delivery is ON — verification, welcome, reset, and schedule emails go to real inboxes via EmailJS."
              : "Without keys, CognitoPlan uses the Demo Mail Preview — every email is shown in-app with a copyable code and never leaves your browser."}
          </p>
        </div>

        {/* Account */}
        <div className="mt-5 border-t border-slate-200 pt-4 dark:border-white/10">
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-white/60">
            <UserCircle2 size={13} className="text-sky-500 dark:text-sky-300" />
            Account
          </h3>
          {session && session !== GUEST_SESSION && account ? (
            <div className="flex items-center justify-between gap-2">
              <p className="truncate text-xs text-slate-600 dark:text-white/60">
                Signed in as{" "}
                <span className="font-medium text-slate-800 dark:text-white/80">
                  {account.name} · {account.email}
                </span>
              </p>
              <button
                onClick={() => {
                  signOut();
                  close();
                }}
                className="shrink-0 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-600 transition hover:bg-red-100 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
              >
                Sign out
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-white/40">
              {session === GUEST_SESSION
                ? "Browsing as guest — sign in from the login screen to enable email features."
                : "Not signed in."}
            </p>
          )}
        </div>

        <div className="mt-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-400/20 dark:bg-emerald-500/[0.06]">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-500 dark:text-emerald-300" />
          <p className="text-[11px] leading-relaxed text-emerald-800/80 dark:text-emerald-100/70">
            Privacy: keys never leave this device except in requests to
            YouTube/Google endpoints. No account, no tracking, no backend.
          </p>
        </div>
      </div>
    </div>
  );
}
