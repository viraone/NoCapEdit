import { useSyncExternalStore } from "react";
import type { Clip } from "@/lib/models/project";
import { cleanClipsAudio, planCleanup } from "@/lib/audio/cleanClips";
import { useEditor } from "@/store/editorStore";

export interface CleanJobState {
  message: string;
  progress: number | null;
  clipCount: number;
}

let job: CleanJobState | null = null;
let abortController: AbortController | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const l of listeners) l();
}

export function getCleanJob(): CleanJobState | null {
  return job;
}

export function useCleanJob(): CleanJobState | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    getCleanJob,
    () => null,
  );
}

export function cancelCleanJob(): void {
  abortController?.abort();
}

export async function runCleanJob(
  project: { id: string; clips: Clip[] },
  ids: string[],
  outerSignal?: AbortSignal,
): Promise<{ ok: boolean; reason?: string }> {
  if (job) {
    return { ok: false, reason: "Noise clean-up is already running." };
  }
  if (outerSignal?.aborted) {
    return { ok: false, reason: "Stopped." };
  }
  const count = planCleanup(project.clips, ids).groups.reduce((n, g) => n + g.clipIds.length, 0);
  const controller = new AbortController();
  abortController = controller;
  const onAbort = () => controller.abort();
  if (outerSignal) {
    outerSignal.addEventListener("abort", onAbort, { once: true });
  }
  job = { message: "Starting", progress: null, clipCount: count };
  notify();
  try {
    const r = await cleanClipsAudio(project, ids, {
      signal: controller.signal,
      onProgress: (message, progress) => {
        job = { message, progress, clipCount: count };
        notify();
      },
    });
    useEditor.getState().setNotice(
      r.cleaned === 0
        ? "Nothing to clean up here."
        : r.cleaned === 1
          ? "Cleaned up the clip audio."
          : `Cleaned up the audio of ${r.cleaned} clips.`,
    );
    return r.cleaned > 0 ? { ok: true } : { ok: false, reason: "Nothing to clean up here." };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") {
      return { ok: false, reason: "Stopped." };
    }
    useEditor.getState().setNotice(
      `Could not clean up the audio: ${e instanceof Error ? e.message : String(e)}`,
    );
    return { ok: false, reason: e instanceof Error ? e.message : String(e) };
  } finally {
    if (outerSignal) {
      outerSignal.removeEventListener("abort", onAbort);
    }
    abortController = null;
    job = null;
    notify();
  }
}
