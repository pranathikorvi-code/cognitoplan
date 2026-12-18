import { create } from "zustand";
import {
  DEFAULT_STATE,
  type Load,
  type PersistedState,
  type StudyBlock,
  type Topic,
  type UndoSnapshot,
} from "../services/schema";
import { loadPersistedState, savePersistedState } from "../services/storage";
import { generateSchedule, CycleError } from "../engine/scheduler";
import { rerouteMissed } from "../engine/panicMode";
import { insertReviewBlock } from "../engine/reviewInsert";
import type { StudyNote, Flashcard, VideoRecommendation } from "../services/schema";
import { extractYouTubeId } from "../services/youtube";
import { uuid } from "../lib/id";
import { buildSampleTopics } from "./sampleData";

export type LoadNotice =
  | { kind: "ok" | "warn" | "error"; text: string }
  | null;

interface AppStore extends PersistedState {
  /** Non-persisted UI notices (load errors, validation messages). */
  notice: LoadNotice;
  /** True while a storage write failed (quota etc.) — non-persisted. */
  storageWarning: boolean;
  /** Non-persisted UI: which topic's video drawer is open, settings modal. */
  videoDrawerTopicId: string | null;
  settingsOpen: boolean;
  assistantOpen: boolean;
  assistantTopicId: string | null;
  assistantTab: "vault" | "assistant";
  pomodoroBlockId: string | null;

  addTopic: (input: {
    title: string;
    subject: string;
    examDate: string;
    load: Load;
    prerequisiteId: string | null;
  }) => { ok: true } | { ok: false; error: string };
  deleteTopic: (id: string) => void;
  toggleBlock: (blockId: string) => void;
  loadSampleWeek: () => void;
  clearAll: () => void;
  setSettings: (patch: Partial<PersistedState["settings"]>) => void;
  missedSession: (blockId: string) => void;
  undoReroute: () => void;
  dismissBanner: () => void;
  openVideoDrawer: (topicId: string) => void;
  closeVideoDrawer: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  openAssistant: (topicId?: string | null, tab?: "vault" | "assistant") => void;
  closeAssistant: () => void;
  addNote: (
    topicId: string,
    text: string,
    source?: StudyNote["source"]
  ) => { ok: boolean; error?: string };
  updateNote: (noteId: string, text: string) => void;
  deleteNote: (noteId: string) => void;
  addFlashcards: (topicId: string, cards: { front: string; back: string }[]) => void;
  scheduleReview: (topicId: string) => void;
  openPomodoro: (blockId: string) => void;
  closePomodoro: () => void;
  pinVideo: (topicId: string, url: string) => { ok: boolean; error?: string };
  unpinVideo: (topicId: string) => void;
  /** Replace entire persisted state (validated backup import). */
  replaceAll: (state: PersistedState) => void;
  setNotice: (n: LoadNotice) => void;
  dismissNotice: () => void;
  dismissStorageWarning: () => void;
}

const UNDO_CAP = 20;

function regenerate(state: PersistedState): PersistedState {
  try {
    return {
      ...state,
      blocks: generateSchedule(state.topics, state.settings),
      // Any input change invalidates prior re-route snapshots.
      undoStack: [],
      banner: null,
    };
  } catch (e) {
    if (e instanceof CycleError) {
      // Unreachable via UI (validated on write) — never lose topic data.
      return { ...state, blocks: [], undoStack: [], banner: null };
    }
    throw e;
  }
}

function persistedSlice(s: PersistedState): PersistedState {
  return {
    topics: s.topics,
    blocks: s.blocks,
    recommendations: s.recommendations,
    notes: s.notes,
    flashcards: s.flashcards,
    banner: s.banner,
    undoStack: s.undoStack,
    settings: s.settings,
  };
}

const initial = (() => {
  const result = loadPersistedState();
  if (result.ok) {
    return {
      state: result.state,
      notice: result.migrated
        ? ({
            kind: "ok",
            text: "Saved data upgraded to the latest format.",
          } as LoadNotice)
        : null,
    };
  }
  if (result.reason === "corrupt" || result.reason === "invalid") {
    return {
      state: DEFAULT_STATE,
      notice: {
        kind: "warn",
        text: `Previous saved data could not be read${
          result.quarantinedKey ? " — a backup copy was preserved" : ""
        }. Starting fresh.`,
      } as LoadNotice,
    };
  }
  if (result.reason === "future_version") {
    return {
      state: DEFAULT_STATE,
      notice: {
        kind: "error",
        text: "Saved data was created by a newer version of CognitoPlan and can't be loaded here.",
      } as LoadNotice,
    };
  }
  return { state: DEFAULT_STATE, notice: null };
})();

export const useStore = create<AppStore>((set, get) => {
  const save = () => {
    const res = savePersistedState(persistedSlice(get()));
    set({ storageWarning: !res.ok });
  };

  // Mutations that change schedule inputs → regenerate + clear undo/banner.
  const persist = (partial: Partial<PersistedState>) => {
    const next = regenerate({ ...get(), ...partial } as PersistedState);
    set(next);
    const res = savePersistedState(persistedSlice(next));
    set({ storageWarning: !res.ok });
  };

  // Mutations that DON'T affect the schedule (notes, flashcards) —
  // must not regenerate or Panic Mode state would be wiped.
  const persistNoRegen = (partial: Partial<PersistedState>) => {
    set(partial);
    save();
  };

  return {
    ...initial.state,
    notice: initial.notice,
    storageWarning: false,
    videoDrawerTopicId: null,
    settingsOpen: false,
    assistantOpen: false,
    assistantTopicId: null,
    assistantTab: "vault",
    pomodoroBlockId: null,

    setNotice: (notice) => set({ notice }),
    dismissNotice: () => set({ notice: null }),
    dismissStorageWarning: () => set({ storageWarning: false }),

    addTopic: (input) => {
      const title = input.title.trim();
      const subject = input.subject.trim();
      if (!title) return { ok: false, error: "Topic title is required." };
      if (!subject) return { ok: false, error: "Subject is required." };
      // A new node can't form a cycle: nothing can depend on it yet, and it
      // isn't its own prerequisite (picker excludes nothing for new topics —
      // self-reference is impossible without an id).
      const topic: Topic = {
        id: uuid(),
        title,
        subject,
        examDate: input.examDate,
        load: input.load,
        prerequisiteId: input.prerequisiteId,
        createdAt: new Date().toISOString(),
      };
      persist({ topics: [...get().topics, topic] });
      return { ok: true };
    },

    deleteTopic: (id) => {
      const topics = get()
        .topics.filter((t) => t.id !== id)
        .map((t) =>
          t.prerequisiteId === id ? { ...t, prerequisiteId: null } : t
        );
      persist({
        topics,
        blocks: get().blocks.filter((b: StudyBlock) => b.topicId !== id),
        notes: get().notes.filter((n) => n.topicId !== id),
        flashcards: get().flashcards.filter((f) => f.topicId !== id),
        recommendations: get().recommendations.filter((r) => r.topicId !== id),
      });
    },

    toggleBlock: (blockId) => {
      const blocks = get().blocks.map((b) =>
        b.id === blockId
          ? {
              ...b,
              status:
                b.status === "completed" ? "scheduled" : "completed",
              completedAt:
                b.status === "completed" ? null : new Date().toISOString(),
            }
          : b
      ) as StudyBlock[];
      // Toggle doesn't change schedule shape — skip regeneration.
      set({ blocks });
      const res = savePersistedState(persistedSlice(get()));
      set({ storageWarning: !res.ok });
    },

    loadSampleWeek: () => {
      persist({
        topics: buildSampleTopics(),
        blocks: [],
        undoStack: [],
        banner: null,
        notes: [],
        flashcards: [],
        recommendations: [],
      });
      set({
        notice: {
          kind: "ok",
          text: "Sample exam week loaded — 10 topics across 3 subjects.",
        },
      });
    },

    setSettings: (patch) => {
      persist({ settings: { ...get().settings, ...patch } });
    },

    missedSession: (blockId) => {
      const res = rerouteMissed(
        get().blocks,
        get().topics,
        get().settings,
        blockId
      );
      if (!res.ok) {
        set({ notice: { kind: "error", text: res.error } });
        return;
      }
      // Push undo snapshot BEFORE mutating.
      const snapshot: UndoSnapshot = {
        blocks: get().blocks.map((b) => ({ ...b })),
        banner: get().banner,
        action: "panic_reroute",
        takenAt: new Date().toISOString(),
      };
      const undoStack = [...get().undoStack, snapshot].slice(-UNDO_CAP);
      set({ blocks: res.blocks, banner: res.banner, undoStack });
      const save = savePersistedState(persistedSlice(get()));
      set({ storageWarning: !save.ok });
    },

    undoReroute: () => {
      const stack = [...get().undoStack];
      const snap = stack.pop();
      if (!snap) {
        set({ notice: { kind: "warn", text: "Nothing to undo." } });
        return;
      }
      set({
        blocks: snap.blocks,
        banner: snap.banner,
        undoStack: stack,
        notice: { kind: "ok", text: "Re-route undone." },
      });
      const save = savePersistedState(persistedSlice(get()));
      set({ storageWarning: !save.ok });
    },

    dismissBanner: () => set({ banner: null }),

    openVideoDrawer: (topicId) => set({ videoDrawerTopicId: topicId }),
    closeVideoDrawer: () => set({ videoDrawerTopicId: null }),
    openSettings: () => set({ settingsOpen: true }),
    closeSettings: () => set({ settingsOpen: false }),

    openAssistant: (topicId = null, tab = "vault") =>
      set({ assistantOpen: true, assistantTopicId: topicId, assistantTab: tab }),
    closeAssistant: () => set({ assistantOpen: false }),

    addNote: (topicId, text, source = "typed") => {
      const trimmed = text.trim();
      if (!trimmed) return { ok: false, error: "Note can't be empty." };
      if (trimmed.length > 50_000)
        return { ok: false, error: "Note is too long (50k char max)." };
      if (!get().topics.some((t) => t.id === topicId))
        return { ok: false, error: "Topic no longer exists." };
      const note: StudyNote = {
        id: uuid(),
        topicId,
        text: trimmed,
        source,
        createdAt: new Date().toISOString(),
      };
      persistNoRegen({ notes: [...get().notes, note] });
      return { ok: true };
    },

    updateNote: (noteId, text) => {
      const trimmed = text.trim();
      if (!trimmed || trimmed.length > 50_000) return;
      persistNoRegen({
        notes: get().notes.map((n) =>
          n.id === noteId ? { ...n, text: trimmed } : n
        ),
      });
    },

    deleteNote: (noteId) => {
      persistNoRegen({ notes: get().notes.filter((n) => n.id !== noteId) });
    },

    addFlashcards: (topicId, cards) => {
      if (!get().topics.some((t) => t.id === topicId)) {
        set({ notice: { kind: "error", text: "Topic no longer exists." } });
        return;
      }
      const fresh: Flashcard[] = cards.map((c) => ({
        id: uuid(),
        topicId,
        front: c.front.slice(0, 500),
        back: c.back.slice(0, 2000),
        reviewedAt: null,
      }));
      persistNoRegen({ flashcards: [...get().flashcards, ...fresh] });
    },

    scheduleReview: (topicId) => {
      if (!get().topics.some((t) => t.id === topicId)) {
        set({ notice: { kind: "error", text: "Topic no longer exists." } });
        return;
      }
      const res = insertReviewBlock(get().blocks, topicId, get().settings);
      if (!res.ok) {
        set({ notice: { kind: "error", text: res.error } });
        return;
      }
      const snapshot: UndoSnapshot = {
        blocks: get().blocks.map((b) => ({ ...b })),
        banner: get().banner,
        action: "review_insert",
        takenAt: new Date().toISOString(),
      };
      const undoStack = [...get().undoStack, snapshot].slice(-UNDO_CAP);
      set({ blocks: res.blocks, undoStack });
      save();
      set({
        notice: {
          kind: "ok",
          text: "Light review session added to your low-energy slot.",
        },
      });
    },

    openPomodoro: (blockId) => set({ pomodoroBlockId: blockId }),
    closePomodoro: () => set({ pomodoroBlockId: null }),

    pinVideo: (topicId, url) => {
      if (!get().topics.some((t) => t.id === topicId))
        return { ok: false, error: "Topic no longer exists." };
      const videoId = extractYouTubeId(url);
      if (!videoId)
        return { ok: false, error: "Enter a valid YouTube video link." };
      const rec: VideoRecommendation = {
        id: uuid(),
        topicId,
        title: "Pinned lesson",
        channelName: "Pinned by you",
        channelSubs: null,
        durationSec: null,
        ratingBadge: "Pinned",
        url: `https://www.youtube.com/watch?v=${videoId}`,
        source: "search_fallback",
        fetchedAt: new Date().toISOString(),
      };
      persistNoRegen({
        recommendations: [
          ...get().recommendations.filter(
            (r) => !(r.topicId === topicId && r.source === "search_fallback")
          ),
          rec,
        ],
      });
      return { ok: true };
    },

    unpinVideo: (topicId) => {
      persistNoRegen({
        recommendations: get().recommendations.filter(
          (r) => !(r.topicId === topicId && r.source === "search_fallback")
        ),
      });
    },

    replaceAll: (state) => {
      set({ ...state, notice: { kind: "ok", text: "Backup restored successfully." } });
      save();
    },

    clearAll: () => {
      persist({ ...DEFAULT_STATE, settings: get().settings });
      set({ notice: { kind: "ok", text: "All data cleared." } });
    },
  };
});
