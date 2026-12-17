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
): Promise<void> {
  if (job) return;
  const count = planCleanup(project.clips, ids).groups.reduce((n, g) => n + g.clipIds.length, 0);
  const controller = new AbortController();
  abortController = controller;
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
  } catch (e) {
    if (!(e instanceof DOMException && e.name === "AbortError")) {
      useEditor.getState().setNotice(
        `Could not clean up the audio: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  } finally {
    abortController = null;
    job = null;
    notify();
  }
}
