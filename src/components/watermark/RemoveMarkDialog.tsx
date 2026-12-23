"use client";

import { useEffect, useRef, useState } from "react";
import type { Clip } from "@/lib/models/project";
import { useEditor } from "@/store/editorStore";
import { grabSourceFrame } from "@/lib/media/grabSourceFrame";
import { removeClipMark, restoreClipMark, type FracBox } from "@/lib/watermark/applyMark";
import { MarkBoxPicker } from "@/components/watermark/MarkBoxPicker";
import { MarkResult } from "@/components/watermark/MarkResult";
import { Modal } from "@/components/ui/Modal";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { calmPrimary, calmSecondary } from "@/components/ui/Calm";

export function RemoveMarkDialog({
  clip,
  startBox,
  onClose,
}: {
  clip: Clip;
  startBox?: FracBox | null;
  onClose: () => void;
}) {
  const time = clip.inPoint + (clip.outPoint - clip.inPoint) / 2;

  const [before, setBefore] = useState<string | null>(null);
  const [frameFailed, setFrameFailed] = useState(false);
  const [box, setBox] = useState<FracBox | null>(startBox ?? null);
  const [job, setJob] = useState<{ message: string; progress: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ found: boolean; after: string | null } | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  const busy = job !== null;

  useEffect(() => {
    let ignore = false;
    const url = useEditor.getState().assetUrls[clip.assetId];
    void (url ? grabSourceFrame(url, time, 960) : Promise.resolve(null)).then((frame) => {
      if (ignore) {
        return;
      }
      if (frame) {
        setBefore(frame);
      } else {
        setFrameFailed(true);
      }
    });
    return () => {
      ignore = true;
    };
    // The "before" picture must stay even though the clip's assetId changes after removal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      controllerRef.current?.abort();
    };
  }, []);

  async function onRemove() {
    if (!box) {
      return;
    }
    setError(null);
    const controller = new AbortController();
    controllerRef.current = controller;
    setJob({ message: "Starting", progress: null });
    try {
      const result = await removeClipMark(
        clip.id,
        box,
        (message, progress) => setJob({ message, progress }),
        controller.signal
      );
      const state = useEditor.getState();
      const now = state.project?.clips.find((c) => c.id === clip.id);
      const url = now ? state.assetUrls[now.assetId] : undefined;
      const after = url ? await grabSourceFrame(url, time, 960) : null;
      setDone({ found: result.found, after });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      setJob(null);
    }
  }

  async function onRestore() {
    setError(null);
    try {
      await restoreClipMark(clip.id);
      setDone(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Modal open onClose={onClose} title="Remove watermark" width="max-w-2xl" required={busy}>
      <div className="space-y-3" data-remove-mark>
        {done && box && before ? (
          <MarkResult
            before={before}
            after={done.after}
            box={box}
            frameAspect={clip.width / clip.height}
            found={done.found}
            onRestore={onRestore}
            onKeep={onClose}
          />
        ) : (
          <>
            <p className="text-[13px]">
              Drag a box around the watermark. It must stay in the same place for the whole clip.
            </p>
            {before ? (
              <MarkBoxPicker frame={before} box={box} onBox={setBox} disabled={busy} />
            ) : frameFailed ? (
              <p className="text-[13px]">The picture of this clip could not be loaded.</p>
            ) : (
              <p className="text-[13px]">Loading a picture from your video…</p>
            )}
            {busy ? (
              <div className="space-y-2">
                <p className="text-[13px]">
                  {job?.message}
                  {typeof job?.progress === "number" ? ` ${Math.round(job.progress * 100)}%` : ""}
                </p>
                <ProgressBar value={job?.progress ?? null} />
                <button
                  type="button"
                  className={`${calmSecondary} w-full`}
                  onClick={() => controllerRef.current?.abort()}
                >
                  Stop
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={`${calmPrimary} w-full`}
                disabled={!box || !before}
                onClick={onRemove}
              >
                Remove watermark
              </button>
            )}
          </>
        )}
        {error ? (
          <p role="alert" className="text-[13px] text-sys-red">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
