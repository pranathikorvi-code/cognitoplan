import { useRef, useState } from "react";
import { FileUp, Loader2 } from "lucide-react";
import { useStore } from "../../state/store";
import { extractText, isAcceptedFile } from "../../services/fileText";
import { cn } from "../../lib/cn";

interface Props {
  topicId: string;
  /** Compact variant for tight spaces (e.g. assistant panel). */
  compact?: boolean;
  /** "button" renders a plain action button instead of the drop zone. */
  variant?: "zone" | "button";
  label?: string;
}

/** Drag & drop / browse upload → vault note (source: "file"). */
export function UploadZone({ topicId, compact, variant = "zone", label }: Props) {
  const addNote = useStore((s) => s.addNote);
  const setNotice = useStore((s) => s.setNotice);
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const ingest = async (file: File) => {
    setError(null);
    setSaved(null);
    if (!isAcceptedFile(file.name)) {
      setError("Unsupported file — use .txt, .md, or .pdf.");
      return;
    }
    setBusy(file.name);
    try {
      const text = await extractText(file);
      const res = addNote(topicId, `# ${file.name}\n\n${text}`, "file");
      if (!res.ok) {
        setError(res.error ?? "Couldn't save note.");
        return;
      }
      setSaved(`Saved “${file.name}” to vault`);
      setNotice({ kind: "ok", text: `Uploaded ${file.name} to your vault.` });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't read that file.");
    } finally {
      setBusy(null);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const hiddenInput = (
    <input
      ref={inputRef}
      type="file"
      accept=".txt,.md,.markdown,.text,.pdf"
      className="hidden"
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) void ingest(f);
      }}
    />
  );

  if (variant === "button") {
    return (
      <span className="inline-flex flex-col">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy !== null}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-40 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
        >
          {busy ? (
            <Loader2 size={12} className="animate-spin" />
          ) : (
            <FileUp size={12} />
          )}
          {busy ? `Reading ${busy}…` : (label ?? "Upload Notes")}
        </button>
        {hiddenInput}
        {error && (
          <span className="mt-1 text-[11px] text-red-600 dark:text-red-300">
            {error}
          </span>
        )}
        {saved && !error && (
          <span className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-300">
            {saved}
          </span>
        )}
      </span>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void ingest(f);
        }}
        disabled={busy !== null}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-3 text-center transition",
          compact ? "py-3" : "py-4",
          dragOver
            ? "border-indigo-400 bg-indigo-50 dark:border-indigo-400/60 dark:bg-indigo-500/10"
            : "border-slate-300 bg-slate-50 hover:border-indigo-300 hover:bg-indigo-50/50 dark:border-white/15 dark:bg-white/[0.02] dark:hover:border-indigo-400/40 dark:hover:bg-indigo-500/[0.06]",
          busy && "opacity-60"
        )}
      >
        {busy ? (
          <Loader2 size={16} className="animate-spin text-indigo-500 dark:text-indigo-300" />
        ) : (
          <FileUp size={16} className="text-slate-400 dark:text-white/40" />
        )}
        <span className="text-[11px] font-medium text-slate-600 dark:text-white/60">
          {busy ? `Reading ${busy}…` : "Drop notes here or browse"}
        </span>
        <span className="text-[10px] text-slate-400 dark:text-white/30">
          .txt · .md · .pdf — saved to this topic's vault
        </span>
      </button>
      {hiddenInput}
      {error && (
        <p className="mt-1 text-[11px] text-red-600 dark:text-red-300">{error}</p>
      )}
      {saved && !error && (
        <p className="mt-1 text-[11px] text-emerald-600 dark:text-emerald-300">
          {saved}
        </p>
      )}
    </div>
  );
}
