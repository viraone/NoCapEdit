"use client";
import { useRef, useState } from "react";
import { ArrowLeftRight, Trash2 } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { runBetween } from "@/lib/edit/clipRun";
import type { Clip } from "@/lib/models/project";
import type { ClipLayout } from "@/lib/models/timeline";
import { reorderClip } from "@/lib/models/clipOps";
import { formatTime } from "@/lib/utils/time";
import { clamp } from "@/lib/utils/math";
import { stretchOf, type Slack } from "@/lib/edit/reelStretch";
import { cx } from "@/lib/utils/cx";
import { focusModality } from "@/components/editor/spaceShortcut";
import { Filmstrip } from "./Filmstrip";
import { visibleWindow } from "./dockLayout";
import type { InOut, TrimDrag } from "./useReelStretch";
import { CLICK_SLOP, CLIP_PAD, EDGE } from "./laneConstants";
import { useSafeTrim } from "@/lib/edit/safeTrimStore";
import { clipWords, safeEdge, type SourceWord } from "@/lib/edit/safeTrim";
import { hasShotChange } from "@/lib/edit/shotChange";

/** Pointer travel before a press on a clip body becomes a reorder drag. */
const DRAG_THRESHOLD = 8;

/** After a trim, warn when the clip grew into a different shot. */
function checkShotChange(clipId: string, dIn: number, dOut: number) {
  const st = useEditor.getState();
  const now = st.project?.clips.find((c) => c.id === clipId);
  if (!now) return;
  const urls = st.assetUrls;
  const project = st.project;
  if (!project || !urls) return;
  const setNotice = st.setNotice;
  if (now.inPoint < dIn) {
    hasShotChange(project, urls, clipId, now.inPoint, dIn)
      .then((v) => {
        if (v) setNotice("The part you added shows a different shot. Press Undo to take it back.");
      })
      .catch(() => {});
  }
  if (now.outPoint > dOut) {
    hasShotChange(project, urls, clipId, dOut, now.outPoint)
      .then((v) => {
        if (v) setNotice("The part you added shows a different shot. Press Undo to take it back.");
      })
      .catch(() => {});
  }
}

/** Insertion slot for a pointer at project time t: the number of clips whose middle lies before it. */
function insertionIndex(layouts: ClipLayout[], t: number): number {
  let k = 0;
  for (const l of layouts) if ((l.start + l.end) / 2 < t) k++;
  return k;
}

/**
 * Where the media and any stretched-out part sit inside a clip block `width`
 * px wide. While a reel's edge is dragged past its media, the block grows and
 * the part with no media yet is drawn as a ghost on that side.
 */
export function stretchGeometry(clip: Clip, width: number, pxPerSec: number) {
  const st = stretchOf(clip);
  const left = Math.min(width, (st.before / clip.speed) * pxPerSec);
  const right = Math.min(width - left, (st.after / clip.speed) * pxPerSec);
  return { left, right, mediaW: Math.max(0, width - left - right), inPoint: Math.max(0, clip.inPoint), outPoint: Math.min(clip.duration, clip.outPoint), ...st };
}

/** Striped placeholder for the seconds a drag is pulling back from the source video. */
export function StretchGhost({ side, width, seconds }: { side: "l" | "r"; width: number; seconds: number }) {
  return (
    <div
      className={cx("pointer-events-none absolute inset-y-0 flex items-center justify-center overflow-hidden text-[12px] font-semibold text-white", side === "l" ? "left-0" : "right-0")}
      style={{ width, backgroundImage: "repeating-linear-gradient(135deg, rgba(10,132,255,0.45) 0 5px, rgba(10,132,255,0.12) 5px 10px)" }}
      data-stretch-ghost={side}
      title="This part comes back from the source video when you let go"
    >
      {width > 40 && <span className="rounded bg-black/60 px-1 py-0.5 tabular-nums">+{seconds.toFixed(1)} s</span>}
    </div>
  );
}

/** Tooltip for a trim handle: how much can still be dragged out on that side. */
function handleTitle(seconds: number, side: "before" | "after"): string {
  return seconds > 0.05 ? `Drag out to bring back up to ${formatTime(seconds)} ${side} this` : "Drag to trim";
}

export function ClipBlock({
  layout,
  layouts,
  pxPerSec,
  laneH,
  selected,
  active,
  onDropIndicator,
  slack,
  onTrimEnd,
  onStretch,
  view,
  onCut,
  cutHover,
  onRemove,
  cutSide,
  onContextMenu,
}: {
  layout: ClipLayout;
  layouts: ClipLayout[];
  pxPerSec: number;
  /** Height of the video lane; the block fills it minus CLIP_PAD on each side. */
  laneH: number;
  selected: boolean;
  active: boolean;
  /** x (px) of the insertion slot while a reorder drag is in progress, null when none. */
  onDropIndicator: (x: number | null) => void;
  /** On a reel: seconds of the source video the edges may be dragged out past the media on each side. Null: the edges stop at the media. */
  slack: Slack | null;
  /** An edge drag ended (inside its undo transaction); returns the in/out points to cut from the source when it went past the media. */
  onTrimEnd: (drag: TrimDrag) => InOut | null;
  /** Cuts the wider range from the source, after the transaction closed. */
  onStretch: (req: InOut) => void;
  /** Timeline range (px) being drawn: the filmstrip only gets a canvas for its part of it. */
  view: { from: number; to: number };
  /** A click (no drag) on the body at project time t: cut the clip there. */
  onCut: (t: number) => void;
  /** The pointer is over a spot a click would cut: the arrow replaces the grab hand. */
  cutHover: boolean;
  /** The trash button on the block was clicked: remove this clip. */
  onRemove: () => void;
  /** Set right after a cut on the half this block is: which way it pulls apart (see .rf-cut animations). */
  cutSide?: string;
  /** Right-click on the block: opens the sound menu for this clip. */
  onContextMenu?: (e: React.MouseEvent<HTMLElement>, clipId: string) => void;
}) {
  const { update, beginTransaction, endTransaction, select, selectRun, setTool } = useEditor.getState();
  const clipRun = useEditor((s) => s.clipRun);
  const { clip } = layout;
  const looksSelected = selected || clipRun.includes(clip.id);
  const width = Math.max(6, layout.duration * pxPerSec);
  const blockH = laneH - CLIP_PAD * 2;
  const geo = stretchGeometry(clip, width, pxPerSec);
  const strip = visibleWindow(layout.start * pxPerSec + geo.left, geo.mediaW, view);
  // How much can still be dragged out on each side: the media's own slack, then the source past it.
  const availBefore = clip.inPoint + (slack?.before ?? 0);
  const availAfter = clip.duration - clip.outPoint + (slack?.after ?? 0);
  /** Hands a finished edge drag to the dock: where it began and where the edges are now (maybe past the media). */
  const finishTrim = (from: InOut): InOut | null => {
    const now = useEditor.getState().project?.clips.find((c) => c.id === clip.id);
    if (!now) return null;
    return onTrimEnd({ clipId: clip.id, from, to: { inPoint: now.inPoint, outPoint: now.outPoint } });
  };
  // The waveform keeps its 28-of-68 share of the block as the lane grows, within sane bounds.
  const drag = useRef<{ mode: "l" | "r" | "none" | "reorder"; startX: number; inPoint: number; outPoint: number; slot: number | null; onTag: boolean; wasSelected: boolean; hadRun: boolean; words?: SourceWord[]; cuts: string | null } | null>(null);
  const [dragging, setDragging] = useState(false);
  /** Project time under the pointer, measured against the lane so scrolling is accounted for. */
  const laneTime = (e: React.PointerEvent<HTMLDivElement>) => {
    const lane = e.currentTarget.parentElement!;
    return (e.clientX - lane.getBoundingClientRect().left) / pxPerSec;
  };
  const slotX = (k: number) => (k < layouts.length ? layouts[k].start : layouts[layouts.length - 1].end) * pxPerSec;
  return (
    <div
      className={cx(
        "group absolute top-1 overflow-hidden rounded-lg border-2 bg-sys-gray6 select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
        dragging ? "cursor-grabbing opacity-60" : cutHover ? "cursor-default" : "cursor-grab",
        // Blue means selected: what Remove and Delete act on. The clip under the playhead only gets a faint outline.
        looksSelected ? "border-sys-blue ring-2 ring-sys-blue/40" : active ? "border-white/30" : "border-sys-gray4",
      )}
      style={{ left: layout.start * pxPerSec, width, height: blockH }}
      data-clip={clip.id}
      data-cut={cutSide}
      role="button"
      tabIndex={0}
      aria-pressed={looksSelected}
      aria-label={`Clip ${clip.name}, ${formatTime(layout.duration)} long`}
      onContextMenu={(e) => onContextMenu?.(e, clip.id)}
      onKeyDown={(e) => {
        // The trash button inside keeps its own keys.
        if (e.target !== e.currentTarget) return;
        if (e.key !== "Enter" && e.key !== " " && e.code !== "Space") return;
        // Space after a click stays play/pause; Space from the keyboard selects this clip.
        if ((e.key === " " || e.code === "Space") && focusModality.isPointerFocused()) return;
        e.preventDefault();
        select({ kind: "clip", id: clip.id });
      }}
      onPointerDown={(e) => {
        // Right-click (and ctrl-click on a Mac) opens the sound menu: it must not start a drag, cut or trim.
        if (e.button !== 0 || e.ctrlKey) return;
        e.stopPropagation();
        const st = useEditor.getState();
        if (e.shiftKey) {
          const sel = st.selection;
          if (sel && sel.kind === "clip" && sel.id !== clip.id) {
            const run = runBetween(st.project?.clips ?? [], sel.id, clip.id);
            if (run.length) {
              selectRun(run);
              return;
            }
          }
        }
        const r = e.currentTarget.getBoundingClientRect();
        const lx = e.clientX - r.left;
        const mode = lx < EDGE ? "l" : lx > r.width - EDGE ? "r" : "none";
        // Whether this press only selects: the first click on a clip selects it, the next one cuts.
        const wasSelected = selected;
        const hadRun = st.clipRun.length > 0;
        select({ kind: "clip", id: clip.id });
        // Where the press began: the block captures the pointer, so the release no longer says.
        const cues = useEditor.getState().project?.cues ?? [];
        const words = (mode === "l" || mode === "r") && useSafeTrim.getState().on ? clipWords(cues, layout.start, clip) : undefined;
        drag.current = { mode, startX: e.clientX, inPoint: clip.inPoint, outPoint: clip.outPoint, slot: null, onTag: (e.target as Element).closest("[data-clip-tag]") !== null, wasSelected, hadRun, words, cuts: null };
        e.currentTarget.setPointerCapture(e.pointerId);
        if (mode !== "none") beginTransaction();
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        if (d.mode === "none") {
          if (Math.abs(e.clientX - d.startX) < DRAG_THRESHOLD) return;
          // Past the threshold a press on the body becomes a reorder drag (one undo step).
          d.mode = "reorder";
          beginTransaction();
          setDragging(true);
        }
        if (d.mode === "reorder") {
          const k = insertionIndex(layouts, laneTime(e));
          d.slot = k;
          onDropIndicator(slotX(k));
          return;
        }
        const dt = ((e.clientX - d.startX) / pxPerSec) * clip.speed;
        let value = d.mode === "l" ? d.inPoint + dt : d.outPoint + dt;
        if (e.altKey) d.cuts = null;
        if (d.words && !e.altKey) {
          const res = safeEdge(value, d.mode === "l" ? "in" : "out", d.words, d.mode === "l" ? d.inPoint : d.outPoint);
          value = res.time;
          if (res.cuts !== d.cuts) {
            d.cuts = res.cuts;
            if (res.cuts !== null) useEditor.getState().setNotice(`This cut goes through the word "${res.cuts}".`);
          }
        }
        update(
          (p) => {
            const c = p.clips.find((c) => c.id === clip.id);
            if (!c) return;
            // A reel's edges may run past its media into the source's slack; the ghost shows how far.
            if (d.mode === "l") c.inPoint = clamp(value, -(slack?.before ?? 0), d.outPoint - 0.1);
            else c.outPoint = clamp(value, d.inPoint + 0.1, c.duration + (slack?.after ?? 0));
          },
          // Captions and the rest follow the picture, measured from where the drag began.
          { history: false, ripple: true },
        );
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          /* not captured */
        }
        if (!d) return;
        if (d.mode === "none") {
          // A click, not a drag: on a clip that was already selected, cut here. The first click only selects it.
          // Touch has no hover to show where, so it only selects. The name tag and a Shift / Option / ⌘ click only select.
          // A plain click while a run was active only selects the clicked clip (which clears the run), never cuts.
          const selectOnly = !d.wasSelected || d.hadRun || e.shiftKey || e.altKey || e.metaKey || d.onTag;
          if (!selectOnly && e.pointerType !== "touch" && e.button === 0 && Math.abs(e.clientX - d.startX) <= CLICK_SLOP) onCut(laneTime(e));
          return;
        }
        let stretch: InOut | null = null;
        if (d.mode === "reorder") {
          setDragging(false);
          onDropIndicator(null);
          if (d.slot !== null) {
            // Slot k counts the dragged clip itself when it sits before the slot.
            const to = d.slot > layout.index ? d.slot - 1 : d.slot;
            update((p) => void reorderClip(p, clip.id, to), { ripple: true });
          }
        } else stretch = finishTrim({ inPoint: d.inPoint, outPoint: d.outPoint });
        endTransaction();
        if (stretch) onStretch(stretch);
        if ((d.mode === "l" || d.mode === "r") && d.words) {
          if (d.cuts !== null) useEditor.getState().setNotice(`This cut goes through the word "${d.cuts}". Press Undo to take it back.`);
          checkShotChange(clip.id, d.inPoint, d.outPoint);
        }
      }}
      onPointerCancel={() => {
        const d = drag.current;
        drag.current = null;
        if (d?.mode === "reorder") {
          setDragging(false);
          onDropIndicator(null);
        } else if (d && d.mode !== "none") finishTrim({ inPoint: d.inPoint, outPoint: d.outPoint });
        if (d && d.mode !== "none") endTransaction();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setTool("trim");
      }}
    >
      <div className="absolute inset-y-0" style={{ left: geo.left, width: geo.mediaW }}>
        <Filmstrip assetId={clip.assetId} inPoint={geo.inPoint} outPoint={geo.outPoint} width={geo.mediaW} height={blockH} visible={strip} />
      </div>
      {geo.left > 0 && <StretchGhost side="l" width={geo.left} seconds={geo.before} />}
      {geo.right > 0 && <StretchGhost side="r" width={geo.right} seconds={geo.after} />}
      <div
        className="absolute left-1 top-1 flex cursor-pointer items-center gap-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[12px] font-semibold text-white hover:bg-black/85 hover:ring-1 hover:ring-white/40"
        data-clip-tag={clip.id}
        title="Select this clip, then click again to cut where you click."
      >
        <span className="max-w-32 truncate">{clip.name}</span>
        <span className="text-white/70">{formatTime(layout.duration)}</span>
        {clip.speed !== 1 && <span className="text-sys-yellow">{clip.speed}×</span>}
      </div>
      {layout.transitionOut > 0 && (
        <div className="absolute bottom-1 right-1 flex items-center gap-0.5 rounded bg-sys-purple/80 px-1 text-[11px] text-white" title={`${clip.transition.type} ${clip.transition.duration}s`}>
          <ArrowLeftRight size={9} /> {clip.transition.type}
        </div>
      )}
      {width >= 44 && (
        <button
          type="button"
          className={cx(
            "absolute right-2 top-1 z-10 flex h-6 w-6 items-center justify-center rounded-md bg-black/70 text-white/85 shadow transition-opacity hover:bg-sys-red hover:text-white focus-visible:opacity-100",
            selected ? "opacity-100" : "opacity-0 group-hover:opacity-100",
          )}
          title="Remove this clip"
          aria-label={`Remove ${clip.name}`}
          data-clip-remove={clip.id}
          // Its own press: no select, no drag, no cut.
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          <Trash2 size={13} />
        </button>
      )}
      <span className="absolute inset-y-0 left-0 w-2.5 cursor-ew-resize bg-white/0 hover:bg-white/30" title={handleTitle(availBefore, "before")} data-trim-handle="l" />
      <span className="absolute inset-y-0 right-0 w-2.5 cursor-ew-resize bg-white/0 hover:bg-white/30" title={handleTitle(availAfter, "after")} data-trim-handle="r" />
    </div>
  );
}
