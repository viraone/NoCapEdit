import { create } from "zustand";
import { whileBusy } from "../utils/busy";
import { useMultiClip } from "./store";
import { buildShotList } from "./shotList";
import { makeTape, removeTape, tapeSupport, type TapeProgress } from "./makeTape";
import { pickFps } from "./tapeFrames";

export type TapePhase = "idle" | "making" | "done" | "error";

export interface TapeResultInfo {
  name: string;
  seconds: number;
  size: number;
  warnings: string[];
  url: string;
}

interface TapeState {
  phase: TapePhase;
  progress: TapeProgress | null;
  result: TapeResultInfo | null;
  error: string | null;
  start: () => Promise<void>;
  stop: () => void;
  save: () => void;
  clear: () => Promise<void>;
}

let controller: AbortController | null = null;
let jobToken = 0;

export const useTape = create<TapeState>((set, get) => ({
  phase: "idle",
  progress: null,
  result: null,
  error: null,

  start: async () => {
    if (get().phase === "making") return;
    const m = useMultiClip.getState();
    const support = tapeSupport();
    if (!support.ok) {
      set({ phase: "error", error: support.reason });
      return;
    }
    if (!m.report || !m.lineUp || m.clips.length === 0) {
      set({ phase: "error", error: "Check your recordings first." });
      return;
    }
    await get().clear();

    const durations: Record<string, number> = {};
    const blobs: Record<string, Blob> = {};
    for (const clip of m.clips) {
      blobs[clip.id] = clip.file;
      if (typeof clip.duration === "number") durations[clip.id] = clip.duration;
    }
    const offsets = m.lineUp.offsets;
    const list = buildShotList({ report: m.report, pictures: m.pictures, lineUp: m.lineUp, durations });
    if (list.shots.length === 0) {
      set({ phase: "error", error: "There is nothing to put on the tape." });
      return;
    }
    const fps = pickFps(m.pictures.find((p) => p.picture.id === list.shots[0].clipId)?.fps ?? 24);

    const token = ++jobToken;
    const abort = new AbortController();
    controller = abort;
    set({ phase: "making", progress: null, error: null, result: null });
    try {
      const res = await whileBusy(() =>
        makeTape({
          list,
          blobs,
          offsets,
          durations,
          laughs: m.report!.moments,
          fps,
          signal: abort.signal,
          onProgress: (p) => set({ progress: p }),
        })
      );
      if (token !== jobToken) {
        await removeTape(res.name);
        return;
      }
      set({
        phase: "done",
        progress: null,
        result: {
          name: res.name,
          seconds: res.seconds,
          size: res.file.size,
          warnings: res.warnings,
          url: URL.createObjectURL(res.file),
        },
      });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        set({ phase: "idle", progress: null });
      } else if (token === jobToken) {
        set({
          phase: "error",
          progress: null,
          error: e instanceof Error ? e.message : "Something went wrong making the tape.",
        });
      }
    } finally {
      if (token === jobToken) controller = null;
    }
  },

  stop: () => {
    jobToken++;
    controller?.abort();
    if (get().phase === "making") set({ phase: "idle", progress: null });
  },

  save: () => {
    const result = get().result;
    if (!result) return;
    const a = document.createElement("a");
    a.href = result.url;
    a.download = "Whole set tape.mp4";
    document.body.appendChild(a);
    a.click();
    a.remove();
  },

  clear: async () => {
    const r = get().result;
    if (r) {
      URL.revokeObjectURL(r.url);
      await removeTape(r.name);
    }
    set({ phase: "idle", progress: null, result: null, error: null });
  },
}));

useMultiClip.subscribe((s, prev) => {
  if (s.report !== prev.report || s.lineUp !== prev.lineUp || s.clips !== prev.clips) {
    const t = useTape.getState();
    if (t.phase === "making") t.stop();
    else if (t.phase !== "idle") void t.clear();
  }
});
