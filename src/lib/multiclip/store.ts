import { create } from "zustand";
import { whileBusy } from "../utils/busy";
import { readSound, readThumb } from "./readSound";
import { lineUp } from "./lineUp";
import { groupRecordings, mergeLaughs, buildSoundReport } from "./soundReport";
import { findLaughsInSamples } from "./laughs";
import { MIN_CLIPS, MAX_CLIPS } from "./types";
import type { ClipSound, LineUp, SoundReport, Laugh } from "./types";

export interface PickedClip {
  id: string;
  file: File;
  name: string;
  duration: number | null;
  width: number;
  height: number;
  thumb: string | null;
}

interface MultiClipState {
  clips: PickedClip[];
  phase: "adding" | "working" | "done" | "error";
  step: 0 | 1 | 2;
  progress: number;
  error: string | null;
  notice: string | null;
  lineUp: LineUp | null;
  report: SoundReport | null;
  reportOpen: boolean;
  addFiles: (files: File[]) => void;
  remove: (id: string) => void;
  reset: () => void;
  openReport: () => void;
  closeReport: () => void;
  stop: () => void;
  check: () => Promise<void>;
}

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv)$/i;
let idCounter = 0;
const nextId = () => `clip-${Date.now()}-${idCounter++}`;

let currentAbort: AbortController | null = null;
let jobToken = 0;

export const useMultiClip = create<MultiClipState>((set, get) => ({
  clips: [],
  phase: "adding",
  step: 0,
  progress: 0,
  error: null,
  notice: null,
  lineUp: null,
  report: null,
  reportOpen: false,

  addFiles: (files) => {
    const state = get();
    if (state.phase === "working") return;
    const videos = files.filter(
      (f) => f.type.startsWith("video/") || VIDEO_EXT.test(f.name)
    );
    const existing = new Set(state.clips.map((c) => `${c.name}:${c.file.size}`));
    const added: PickedClip[] = [];
    let dropped = false;
    for (const file of videos) {
      const key = `${file.name}:${file.size}`;
      if (existing.has(key)) continue;
      if (state.clips.length + added.length >= MAX_CLIPS) {
        dropped = true;
        continue;
      }
      existing.add(key);
      added.push({
        id: nextId(),
        file,
        name: file.name,
        duration: null,
        width: 0,
        height: 0,
        thumb: null,
      });
    }
    if (added.length === 0 && !dropped) return;
    set((s) => ({
      clips: [...s.clips, ...added],
      phase: "adding",
      lineUp: null,
      report: null,
      error: null,
      reportOpen: false,
      notice: dropped ? "5 clips is the most." : s.notice,
    }));
    for (const clip of added) {
      readThumb(clip.file)
        .then((r) => {
          set((s) => {
            if (!s.clips.some((c) => c.id === clip.id)) return {};
            return {
              clips: s.clips.map((c) =>
                c.id === clip.id
                  ? { ...c, duration: r.duration, width: r.width, height: r.height, thumb: r.thumb }
                  : c
              ),
            };
          });
        })
        .catch(() => {});
    }
  },

  remove: (id) => {
    if (get().phase === "working") return;
    set((s) => ({
      clips: s.clips.filter((c) => c.id !== id),
      phase: "adding",
      lineUp: null,
      report: null,
      error: null,
      reportOpen: false,
    }));
  },

  reset: () => {
    if (currentAbort) currentAbort.abort();
    currentAbort = null;
    jobToken++;
    set({
      clips: [],
      phase: "adding",
      step: 0,
      progress: 0,
      error: null,
      notice: null,
      lineUp: null,
      report: null,
      reportOpen: false,
    });
  },

  openReport: () => set({ reportOpen: true }),
  closeReport: () => set({ reportOpen: false }),

  stop: () => {
    if (currentAbort) currentAbort.abort();
    currentAbort = null;
    jobToken++;
    set({ phase: "adding", step: 0, progress: 0, error: null });
  },

  check: async () => {
    const state = get();
    if (state.clips.length < MIN_CLIPS || state.phase === "working") return;
    const token = ++jobToken;
    const abort = new AbortController();
    currentAbort = abort;
    const signal = abort.signal;
    const alive = () => token === jobToken && !signal.aborted;
    set({ phase: "working", step: 0, progress: 0, error: null, notice: null, lineUp: null, report: null, reportOpen: false });
    try {
      await whileBusy(async () => {
        const sounds: ClipSound[] = [];
        const total = state.clips.length;
        for (let i = 0; i < total; i++) {
          const clip = state.clips[i];
          const sound = await readSound(clip.id, clip.file, (f) => {
            if (alive()) set({ progress: (i + f) / total });
          }, signal);
          if (!alive()) return;
          sounds.push(sound);
        }
        if (!alive()) return;
        set({ step: 1, progress: 0 });
        const lineup = await lineUp(sounds, (done, tot) => {
          if (alive()) set({ progress: done / tot });
        });
        if (!alive()) return;
        const matched = Object.keys(lineup.offsets).length;
        if (matched < 2) {
          set({ phase: "error", error: "These clips do not sound like the same show." });
          return;
        }
        set({ step: 2, progress: 0, lineUp: lineup });
        const groups = groupRecordings(sounds, lineup);
        let laughs: Laugh[] = [];
        try {
          const lists: Laugh[][] = [];
          for (const group of groups) {
            const first = sounds.find((s) => s.id === group[0]);
            if (!first) continue;
            const found = await findLaughsInSamples(first.samples, undefined, signal);
            if (!alive()) return;
            const off = lineup.offsets[first.id] ?? 0;
            lists.push(found.map((l) => ({ start: l.start + off, end: l.end + off })));
          }
          laughs = mergeLaughs(lists);
        } catch {
          if (signal.aborted || !alive()) return;
          laughs = [];
          set({ notice: "The laugh finder could not run, so there is no laugh map." });
        }
        if (!alive()) return;
        const report = buildSoundReport(sounds, lineup, groups, laughs);
        set({ report, phase: "done", reportOpen: true, progress: 1 });
      });
    } catch (e) {
      if (!alive()) return;
      set({ phase: "error", error: (e as Error).message });
    } finally {
      if (token === jobToken) currentAbort = null;
    }
  },
}));
