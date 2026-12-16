"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { engine } from "@/lib/playback/engine";
import { playJoin } from "@/lib/coach/playJoin";
import { PLAYER } from "@/lib/coach/previewPlayer";
import { limits, stepStart, stepEnd, type Span, type Word } from "@/lib/coach/editPiece";
import { newDraft, setSpan, undo, pickWord, type Draft } from "@/lib/coach/sectionDraft";
import { spanWarnings } from "@/lib/coach/spanWarnings";
import { SectionTabs, TotalBar } from "@/components/chat/section/SectionBars";
import { MediaMirror } from "@/components/chat/section/VideoMirror";
import { WordPicker } from "@/components/chat/section/WordPicker";
import { TrimStrip } from "@/components/chat/section/TrimStrip";
import { SectionTools } from "@/components/chat/section/SectionTools";
import { partsOf, splitParts, addCut, removeCutAt, dragEdge, zoomView } from "@/lib/coach/spanParts";
import { snapToGap } from "@/lib/coach/quietGaps";
import { useQuietGaps } from "@/lib/coach/useQuietGaps";
import { playParts, lastSeconds } from "@/lib/coach/playParts";
import { useEditor } from "@/store/editorStore";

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
  names?: string[];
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

export function SectionWindow({ originals, pieces, startIndex, words, videoSeconds, min, max, names, onDone, onCancel }: Props) {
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
  const [marks, setMarks] = useState<Record<number, number[]>>({});
  const [selected, setSelected] = useState<number | null>(null);
  const [zoom, setZoom] = useState<{ center: number; width: number } | null>(null);
  const [snap, setSnap] = useState(true);

  const span = draft.spans[index];
  const spanStart = span.start;
  const spanEnd = span.end;
  const { lo, hi } = limits(draft.spans, index, videoSeconds);
  const warnings = spanWarnings(words, span, originals[index], index === 0);
  const gaps = useQuietGaps(view.start, view.end);
  const currentMarks = marks[index] ?? [];
  const currentParts = splitParts(span, currentMarks);
  const selectedPart = selected != null && selected >= 0 && selected < currentParts.length ? currentParts[selected] : null;
  const canDelete = selected != null && currentParts.length > 1;
  const zoomed = zoom !== null;
  const viewForStrip = zoom ? zoomView(view, zoom.center, zoom.width) : view;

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

  /** The word buttons move an edge: pieces cut out of the middle stay cut. */
  const applyWords = (next: Span) => apply(span.cuts ? { ...next, cuts: span.cuts } : next);

  const togglePlay = () => {
    if (playing) {
      stopPreview();
      return;
    }
    stopPreview();
    const stop = playParts(PLAYER, partsOf(draft.spans[index]), () => {
      stopRef.current = null;
      setPlaying(false);
    });
    stopRef.current = stop;
    setPlaying(true);
  };

  const playIntoNext = () => {
    if (index >= draft.spans.length - 1) return;
    stopPreview();
    const currentParts = partsOf(draft.spans[index]);
    const nextParts = partsOf(draft.spans[index + 1]);
    if (currentParts.length === 0 || nextParts.length === 0) return;
    const lastPart = currentParts[currentParts.length - 1];
    const firstPart = nextParts[0];
    const stop = playJoin(PLAYER, lastPart, firstPart, () => {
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
    setSelected(null);
    setZoom(null);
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

  const splitHere = () => {
    const t = useEditor.getState().currentTime;
    const parts = splitParts(span, currentMarks);
    const part = parts.find((p) => t > p.start + 0.05 && t < p.end - 0.05);
    if (part) {
      const newMarks = [...currentMarks, t].sort((a, b) => a - b);
      setMarks((m) => ({ ...m, [index]: newMarks }));
      const newParts = splitParts(span, newMarks);
      const idx = newParts.findIndex((p) => Math.abs(p.start - t) < 1e-6);
      setSelected(idx >= 0 ? idx : null);
    }
  };

  const deleteSelected = () => {
    if (selected != null && selectedPart) {
      const next = addCut(span, selectedPart);
      if (next !== span) {
        apply(next);
        setSelected(null);
        const newParts = partsOf(next);
        const newMarks = currentMarks.filter((m) => newParts.some((p) => m > p.start && m < p.end));
        setMarks((m) => ({ ...m, [index]: newMarks }));
      }
    }
  };

  const reset = () => {
    apply({
      start: Math.max(lo, originals[index].start),
      end: Math.min(hi, originals[index].end),
    });
    setMarks((m) => ({ ...m, [index]: [] }));
    setSelected(null);
    setZoom(null);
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
    const time = snap ? snapToGap(t, gaps, (viewForStrip.end - viewForStrip.start) * 0.012) : t;
    const next = dragEdge(current, edge, time, lo, hi);
    setDraft(setSpan(base, index, next));
  };

  const stepEdge = (edge: "start" | "end", delta: number) => {
    stopPreview();
    const t = Math.round((span[edge] + delta) * 100) / 100;
    const next = dragEdge(span, edge, t, lo, hi);
    apply(next);
    setSelected(null);
    useEditor.getState().setPlaying(false);
    useEditor.getState().seek(next[edge]);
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
        applyWords(handle === "start" ? stepStart(words, span, step, lo) : stepEnd(words, span, step, hi));
        return;
      }
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        doUndo();
        return;
      }
      if (e.key === "s" || e.key === "S") {
        splitHere();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") deleteSelected();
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
            <SectionTabs pieces={pieces} spans={draft.spans} index={index} onSelect={selectTab} names={names} />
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
              onPick={(wordIndex) => applyWords(pickWord(words, draft.spans, index, wordIndex, videoSeconds))}
              onStep={(edge, step) =>
                applyWords(edge === "start" ? stepStart(words, span, step, lo) : stepEnd(words, span, step, hi))
              }
            />
            <div data-testid="section-warnings" className="flex flex-col gap-0.5">
              {warnings.map((warning, i) => (
                <div key={i} className="text-[11px] leading-snug text-coach-warn">
                  ⚠ {warning}
                </div>
              ))}
            </div>
            <TrimStrip
              span={span}
              viewStart={viewForStrip.start}
              viewEnd={viewForStrip.end}
              onDragStart={onDragStart}
              onDrag={onDrag}
              onStep={stepEdge}
              gaps={gaps}
              marks={currentMarks}
              selected={currentParts.length > 1 ? selected : null}
              onScrub={(t) => {
                stopPreview();
                useEditor.getState().setPlaying(false);
                useEditor.getState().seek(t);
                const parts = splitParts(span, currentMarks);
                const idx = parts.findIndex((p) => t >= p.start && t <= p.end);
                setSelected(idx >= 0 ? idx : null);
              }}
              onRestore={(t) => {
                const next = removeCutAt(span, t);
                apply(next);
                setSelected(null);
              }}
            />
            <SectionTools
              canDelete={canDelete}
              snap={snap}
              zoomed={zoomed}
              onSplit={splitHere}
              onDelete={deleteSelected}
              onZoomStart={() => setZoom({ center: span.start, width: 3 })}
              onZoomEnd={() => setZoom({ center: span.end, width: 3 })}
              onZoomIn={() => {
                const currentView = zoom ? zoomView(view, zoom.center, zoom.width) : view;
                const currentWidth = currentView.end - currentView.start;
                const newWidth = Math.max(1, currentWidth / 2);
                const t = useEditor.getState().currentTime;
                const center = t >= currentView.start && t <= currentView.end ? t : (currentView.start + currentView.end) / 2;
                setZoom({ center, width: newWidth });
              }}
              onZoomOut={() => {
                const currentView = zoom ? zoomView(view, zoom.center, zoom.width) : view;
                const currentWidth = currentView.end - currentView.start;
                const newWidth = currentWidth * 2;
                const baseWidth = view.end - view.start;
                if (newWidth >= baseWidth) {
                  setZoom(null);
                } else {
                  const t = useEditor.getState().currentTime;
                  const center = t >= currentView.start && t <= currentView.end ? t : (currentView.start + currentView.end) / 2;
                  setZoom({ center, width: newWidth });
                }
              }}
              onZoomWhole={() => setZoom(null)}
              onPlayEnd={() => {
                stopPreview();
                const parts = partsOf(span);
                const last = lastSeconds(parts, 2);
                const stop = playParts(PLAYER, last, () => {
                  stopRef.current = null;
                  setPlaying(false);
                });
                stopRef.current = stop;
                setPlaying(true);
              }}
              onSnap={(on) => setSnap(on)}
            />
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
