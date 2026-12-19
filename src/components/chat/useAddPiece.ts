"use client";
import { useEffect, useRef, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { insertPiece, type AddSegment } from "@/lib/coach/insertPiece";
import { prepareAdd, type AddStep } from "@/lib/coach/prepareAdd";
import { previewPiece } from "@/lib/coach/previewPiece";
import { layoutClips } from "@/lib/models/timeline";
import { getPreset } from "@/lib/captions/presets";
import { clipsKey } from "@/lib/coach/listenVideo";
import { engine } from "@/lib/playback/engine";
import type { AddPlan } from "@/lib/coach/addPlan";

const PLAYER = {
  getState: () => {
    const s = useEditor.getState();
    return { isPlaying: s.isPlaying, currentTime: s.currentTime, seek: s.seek, setPlaying: (on: boolean) => (on ? engine.play() : engine.pause()) };
  },
  subscribe: (fn: (s: { isPlaying: boolean; currentTime: number; seek: (t: number) => void; setPlaying: (b: boolean) => void }) => void) => useEditor.subscribe((s) => fn(s)),
};

export type AddPhase = "ready" | "previewing" | "added";

export function useAddPiece(plan: Extract<AddPlan, { ok: true }>, snapshot: string): {
  segments: AddSegment[] | null;
  framed: boolean;
  phase: AddPhase;
  note: string;
  seconds: number;
  step: AddStep | null;
  preview: () => void;
  stopPreview: () => void;
  add: () => void;
  play: () => void;
} {
  const [segments, setSegments] = useState<AddSegment[] | null>(null);
  const [framed, setFramed] = useState(false);
  const [phase, setPhase] = useState<AddPhase>("ready");
  const [note, setNote] = useState("");
  const [step, setStep] = useState<AddStep | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const restoreRef = useRef<(() => void) | null>(null);

  const seconds = segments
    ? segments.reduce((sum, s) => sum + (s.end - s.start), 0)
    : plan.end - plan.start;

  useEffect(() => {
    const controller = new AbortController();
    const s = useEditor.getState();
    if (s.project) {
      prepareAdd(
        s.project,
        s.assetUrls,
        { start: plan.start, end: plan.end },
        controller.signal,
        (next) => {
          if (!controller.signal.aborted) {
            setStep(next);
          }
        },
      )
        .then((res) => {
          if (!controller.signal.aborted) {
            setSegments(res.segments);
            setFramed(res.framed);
          }
        })
        .catch(() => {});
    }
    return () => {
      controller.abort();
      const stop = stopRef.current;
      stopRef.current = null;
      stop?.();
      restoreRef.current?.();
    };
  }, [plan.start, plan.end]);

  const insert = (history: boolean): string[] | null => {
    const store = useEditor.getState();
    if (!store.project || !segments || clipsKey(store.project) !== snapshot) {
      setNote("The video changed. Send the message again.");
      return null;
    }
    const maxWords = getPreset(store.project.subtitleStyle.presetId).wordsPerCue;
    let ids: string[] | null = null;
    store.update((d) => {
      ids = insertPiece(d, { at: plan.at, segments, words: plan.words }, maxWords);
    }, history ? undefined : { history: false });
    if (ids === null) {
      setNote("That piece could not be added. Nothing changed.");
    }
    return ids;
  };

  const range = (): { start: number; end: number } => {
    const store = useEditor.getState();
    const reelEnd = store.project ? layoutClips(store.project.clips).slice(-1)[0]?.end ?? 0 : 0;
    return {
      start: 0,
      end: reelEnd,
    };
  };

  const stopPreview = () => {
    const stop = stopRef.current;
    stopRef.current = null;
    stop?.();
    restoreRef.current?.();
  };

  const preview = () => {
    if (phase !== "ready") return;
    const before = structuredClone(useEditor.getState().project);
    const ids = insert(false);
    if (!ids) return;
    setPhase("previewing");
    restoreRef.current = () => {
      restoreRef.current = null;
      stopRef.current = null;
      const now = useEditor.getState().project;
      if (now && before && now.clips.some((c) => c.id === ids[0])) {
        useEditor.getState().update(() => structuredClone(before), { history: false });
      }
      setPhase("ready");
    };
    stopRef.current = previewPiece(PLAYER, range(), () => restoreRef.current?.());
  };

  const add = () => {
    if (phase !== "ready") return;
    const ids = insert(true);
    if (ids) {
      setPhase("added");
      setNote("Added. Undo at the top of the window takes it back.");
    }
  };

  const play = () => {
    previewPiece(PLAYER, range(), () => {});
  };

  return { segments, framed, phase, note, seconds, step, preview, stopPreview, add, play };
}
