/**
 * JSON backup export/import. Export uses the storage envelope format so
 * backups survive schema migrations. Import strictly validates against
 * persistedStateSchema before anything touches localStorage.
 */
import {
  persistedStateSchema,
  pruneDanglingRefs,
  SCHEMA_VERSION,
  type PersistedState,
} from "./schema";

export function exportBackup(state: PersistedState): string {
  return JSON.stringify(
    {
      version: SCHEMA_VERSION,
      savedAt: new Date().toISOString(),
      app: "cognitoplan",
      data: state,
    },
    null,
    2
  );
}

export function downloadJson(content: string, filename: string) {
  const blob = new Blob([content], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export type ImportResult =
  | { ok: true; state: PersistedState }
  | { ok: false; error: string };

export function parseBackup(json: string): ImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "File is not valid JSON." };
  }

  if (typeof raw !== "object" || raw === null) {
    return { ok: false, error: "Backup file is empty or malformed." };
  }

  // Accept envelope ({version, data}) or a bare PersistedState.
  const data =
    "data" in raw && typeof (raw as { data: unknown }).data !== "undefined"
      ? (raw as { data: unknown }).data
      : raw;

  const parsed = persistedStateSchema.safeParse(data);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return {
      ok: false,
      error: `Backup failed validation${
        first ? ` (${first.path.join(".") || "root"}: ${first.message})` : ""
      }. It may be from an incompatible version.`,
    };
  }

  return { ok: true, state: pruneDanglingRefs(parsed.data) };
}
