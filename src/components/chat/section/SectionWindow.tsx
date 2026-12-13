"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { engine } from "@/lib/playback/engine";
import { previewPiece } from "@/lib/coach/previewPiece";
import { playJoin } from "@/lib/coach/playJoin";
import { PLAYER } from "@/lib/coach/previewPlayer";
import { limits, moveStart, moveEnd, stepStart, stepEnd, type Span, type Word } from "@/lib/coach/editPiece";
import { newDraft, setSpan, undo, pickWord, type Draft } from "@/lib/coach/sectionDraft";
import { spanWarnings } from "@/lib/coach/spanWarnings";
import { SectionTabs, TotalBar } from "@/components/chat/section/SectionBars";
import { MediaMirror } from "@/components/chat/section/VideoMirror";
import { WordPicker } from "@/components/chat/section/WordPicker";
import { TrimStrip } from "@/components/chat/section/TrimStrip";

interface Piece {
  start: number;
  end: number;
  label?: string;
}

interface Props {
  originals: Span[];
  pieces: Piece[];
  startIndex: number;
  words: Word[];
  videoSeconds: number;
  min: number;
  max: number;
  onDone: (spans: Span[]) => void;
  onCancel: () => void;
}

type View = { start: number; end: number };

function viewFor(original: Span, span: Span, lo: number, hi: number): View {
  return {
    start: Math.max(lo, Math.min(original.start, span.start) - 10),
    end: Math.min(hi, Math.max(original.end, span.end) + 10),
  };
}

function outside(span: Span, view: View): boolean {
  return span.start < view.start - 1e-6 || span.end > view.end + 1e-6;
}

const BTN = "rounded-lg bg-sys-gray4 px-3 py-2 text-[13px] text-white hover:bg-sys-gray4/80 disabled:opacity-40 disabled:cursor-not-allowed";

export function SectionWindow({ originals, pieces, startIndex, words, videoSeconds, min, max, onDone, onCancel }: Props) {
  const [draft, setDraft] = useState<Draft>(() => newDraft(pieces));
  const [index, setIndex] = useState(startIndex);
  const [view, setView] = useState<View>(() => {
    const bounds = limits(pieces, startIndex, videoSeconds);
    return viewFor(originals[startIndex], pieces[startIndex], bounds.lo, bounds.hi);
  });
  const [playing, setPlaying] = useState(false);
  const stopRef = useRef<(() => void) | null>(null);
  const dragRef = useRef<Draft | null>(null);
  const dragClearRef = useRef<(() => void) | null>(null);

  const span = draft.spans[index];
  const spanStart = span.start;
  const spanEnd = span.end;
  const { lo, hi } = limits(draft.spans, index, videoSeconds);
  const warnings = spanWarnings(words, span, originals[index], index === 0);

  const stopPreview = () => {
    if (stopRef.current) {
      const stop = stopRef.current;
      stopRef.current = null;
      stop();
    }
    setPlaying(false);
  };

  const close = (fn: () => void) => {
    stopPreview();
    fn();
  };

  const keepView = (nextDraft: Draft) => {
    setView((v) => {
      const moved = nextDraft.spans[index];
      if (!outside(moved, v)) return v;
      const bounds = limits(nextDraft.spans, index, videoSeconds);
      return viewFor(originals[index], moved, bounds.lo, bounds.hi);
    });
  };

  const apply = (next: Span) => {
    stopPreview();
    const nextDraft = setSpan(draft, index, next);
    if (nextDraft === draft) return;
    setDraft(nextDraft);
    keepView(nextDraft);
  };

  const togglePlay = () => {
    if (playing) {
      stopPreview();
      return;
    }
    stopPreview();
    const stop = previewPiece(PLAYER, draft.spans[index], () => {
      stopRef.current = null;
      setPlaying(false);
    });
    stopRef.current = stop;
    setPlaying(true);
  };

  const playIntoNext = () => {
    if (index >= draft.spans.length - 1) return;
    stopPreview();
    const stop = playJoin(PLAYER, draft.spans[index], draft.spans[index + 1], () => {
      stopRef.current = null;
      setPlaying(false);
    });
    stopRef.current = stop;
    setPlaying(true);
  };

  const selectTab = (i: number) => {
    if (i === index) return;
    stopPreview();
    setIndex(i);
    const bounds = limits(draft.spans, i, videoSeconds);
    setView(viewFor(originals[i], draft.spans[i], bounds.lo, bounds.hi));
  };

  const doUndo = () => {
    stopPreview();
    const nextDraft = undo(draft);
    if (nextDraft === draft) return;
    setDraft(nextDraft);
    // Show the section Undo changed, so nothing changes out of sight.
    const i = nextDraft.spans.findIndex((s, j) => s.start !== draft.spans[j].start || s.end !== draft.spans[j].end);
    if (i < 0 || i === index) return keepView(nextDraft);
    setIndex(i);
    const bounds = limits(nextDraft.spans, i, videoSeconds);
    setView(viewFor(originals[i], nextDraft.spans[i], bounds.lo, bounds.hi));
  };

  const reset = () => {
    apply({
      start: Math.max(lo, originals[index].start),
      end: Math.min(hi, originals[index].end),
    });
  };

  const onDragStart = () => {
    stopPreview();
    dragClearRef.current?.();
    dragRef.current = draft;
    const clear = () => {
      dragRef.current = null;
      dragClearRef.current = null;
      window.removeEventListener("pointerup", clear);
      window.removeEventListener("pointercancel", clear);
    };
    dragClearRef.current = clear;
    window.addEventListener("pointerup", clear);
    window.addEventListener("pointercancel", clear);
  };

  // TrimStrip's window listeners keep the onDrag from pointerdown, so the draft and the view
  // are the ones from drag start: one whole drag becomes exactly one undo step.
  const onDrag = (edge: "start" | "end", t: number) => {
    const base = dragRef.current;
    if (!base) return;
    const current = base.spans[index];
    const next =
      edge === "start"
        ? moveStart(words, current, t, view.start)
        : moveEnd(words, current, t, view.end);
    setDraft(setSpan(base, index, next));
  };

  // Seek on open, on a tab change, and to the edge an edit moved. Never because a play stopped.
  const lastRef = useRef<{ index: number; start: number; end: number } | null>(null);
  useEffect(() => {
    const prev = lastRef.current;
    lastRef.current = { index, start: spanStart, end: spanEnd };
    if (!prev || prev.index !== index) {
      engine.seek(spanStart);
    } else if (Math.abs(prev.start - spanStart) > 1e-6) {
      engine.seek(spanStart);
    } else if (Math.abs(prev.end - spanEnd) > 1e-6) {
      engine.seek(Math.max(0, spanEnd - 0.1));
    }
  }, [index, spanStart, spanEnd]);

  useEffect(() => {
    return () => {
      if (stopRef.current) stopRef.current();
      dragClearRef.current?.();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        close(onCancel);
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        togglePlay();
        return;
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const handle = (document.activeElement as HTMLElement | null)?.dataset.handle;
        if (handle !== "start" && handle !== "end") return;
        const step: -1 | 1 = e.key === "ArrowLeft" ? -1 : 1;
        apply(handle === "start" ? stepStart(words, span, step, lo) : stepEnd(words, span, step, hi));
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        doUndo();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      data-testid="section-editor"
      role="dialog"
    >
      <div className="max-h-[92vh] w-[780px] max-w-[95vw] overflow-y-auto rounded-xl border border-sys-gray4 bg-sys-gray5 p-4 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <SectionTabs pieces={pieces} spans={draft.spans} index={index} onSelect={selectTab} />
          </div>
          <button
            type="button"
            className="p-1 text-label-2 hover:text-white"
            onClick={() => close(onCancel)}
            aria-label="Cancel"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex items-start gap-4">
          <div className="shrink-0">
            <MediaMirror width={200} height={356} className="rounded-lg bg-black" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            <WordPicker
              words={words}
              span={span}
              disabledBefore={lo}
              disabledAfter={hi}
              onPick={(wordIndex) => apply(pickWord(words, draft.spans, index, wordIndex, videoSeconds))}
              onStep={(edge, step) =>
                apply(edge === "start" ? stepStart(words, span, step, lo) : stepEnd(words, span, step, hi))
              }
            />
            <div data-testid="section-warnings" className="flex flex-col gap-0.5">
              {warnings.map((warning, i) => (
                <div key={i} className="text-[11px] leading-snug text-coach-warn">
                  ⚠ {warning}
                </div>
              ))}
            </div>
            <TrimStrip span={span} viewStart={view.start} viewEnd={view.end} onDragStart={onDragStart} onDrag={onDrag} />
          </div>
        </div>

        <div className="mt-3">
          <TotalBar spans={draft.spans} index={index} min={min} max={max} />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className={BTN} onClick={togglePlay}>
            {playing ? "■ Stop" : "▶ Play"}
          </button>
          {index < draft.spans.length - 1 && (
            <button type="button" data-testid="play-join" className={BTN} onClick={playIntoNext}>
              Play into next
            </button>
          )}
          <button
            type="button"
            data-testid="section-undo"
            className={BTN}
            disabled={draft.history.length === 0}
            onClick={doUndo}
          >
            Undo
          </button>
          <button type="button" className={BTN} onClick={reset}>
            Reset
          </button>
          <button
            type="button"
            className="ml-auto rounded-lg bg-sys-blue px-3 py-2 text-[13px] font-medium text-white hover:bg-sys-blue/90"
            onClick={() => close(() => onDone(draft.spans))}
          >
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
