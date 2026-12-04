"use client";

import { useRef, useState } from "react";
import { useProject } from "../shared";
import { layoutClips } from "@/lib/models/timeline";
import { useRecap } from "@/lib/recap/recapStore";
import { usePlayMoment } from "./usePlayMoment";
import { MomentRow } from "./MomentRow";
import { MomentEditor } from "../MomentEditor";
import { NameMoments } from "./NameMoments";
import { currentOrder, moveId } from "@/lib/recap/order";
import { findSets, setAt } from "@/lib/recap/performers";
import { defaultEdit, editLength } from "@/lib/recap/momentEdits";
import { PHOTO_SECONDS } from "@/lib/recap/photos";
import { END_CARD_SECONDS } from "@/lib/recap/polish";

export function MomentsStep({ onNext }: { onNext: () => void }) {
  const project = useProject();
  const clips = project?.clips ?? [];
  const cues = project?.cues ?? [];
  const duration = layoutClips(clips).reduce((max, l) => Math.max(max, l.end), 0);
  const sets = findSets(cues, duration);

  const laughs = useRecap((s) => s.laughs);
  const kept = useRecap((s) => s.kept);
  const order = useRecap((s) => s.order);
  const opensWith = useRecap((s) => s.opensWith);
  const edits = useRecap((s) => s.edits);
  const names = useRecap((s) => s.names);
  const titles = useRecap((s) => s.titles);
  const editingId = useRecap((s) => s.editingId);
  const openMoment = useRecap((s) => s.openMoment);
  const closeMoment = useRecap((s) => s.closeMoment);
  const toggleKeep = useRecap((s) => s.toggleKeep);
  const setOrder = useRecap((s) => s.setOrder);
  const fitAll = useRecap((s) => s.fitAll);
  const undoFit = useRecap((s) => s.undoFit);
  const beforeFit = useRecap((s) => s.beforeFit);
  const run = useRecap((s) => s.run);
  const opener = useRecap((s) => s.opener);
  const shotSeconds = useRecap((s) => s.shotSeconds);
  const photos = useRecap((s) => s.photos);
  const polish = useRecap((s) => s.polish);

  const { playingId, play } = usePlayMoment();
  const [open, setOpen] = useState(false);
  const dragIndex = useRef<number | null>(null);

  const ids = currentOrder(order, laughs ?? [], kept, opensWith);
  const editOf = (l: { id: string; start: number; end: number }) => edits[l.id] ?? defaultEdit(l, cues, duration);
  const nameOf = (l: { id: string; start: number }) => {
    const i = setAt(sets, l.start);
    const performer = i >= 0 ? (names[i] ?? sets[i].name) : "";
    return performer || titles[l.id] || "Moment";
  };
  const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

  const extra = (opener && shotSeconds > 0 ? shotSeconds : 0) + photos.length * PHOTO_SECONDS + (polish.endCard ? END_CARD_SECONDS : 0);
  const total = ids.reduce((sum, id) => {
    const l = (laughs ?? []).find((x) => x.id === id);
    return sum + (l ? editLength(editOf(l)) : 0);
  }, 0) + extra;

  const hidden = (laughs ?? []).filter((l) => !kept.includes(l.id));

  return (
    <div className="space-y-2">
      <p className="text-[16px] font-semibold text-white">Your moments</p>
      <p className="text-[13px] text-white/60">{laughs?.length === 0 ? "No laughs were found in this video." : "Tap one to adjust. Drag to reorder."}</p>
      <NameMoments />
      {ids.map((id, idx) => {
        const l = (laughs ?? []).find((x) => x.id === id);
        if (!l) return null;
        const nm = nameOf(l);
        const title = titles[id];
        const detail = editLength(editOf(l)).toFixed(1) + " s" + (title && nm !== title ? " · " + title : "");
        return (
          <MomentRow
            key={id}
            name={nm}
            detail={detail}
            playing={playingId === id}
            open={editingId === id}
            first={idx === 0}
            last={idx === ids.length - 1}
            onPlay={() => play(id, editOf(l))}
            onToggle={() => (editingId === id ? closeMoment() : openMoment(id))}
            onUp={() => setOrder(moveId(ids, id, -1))}
            onDown={() => setOrder(moveId(ids, id, 1))}
            onRemove={() => toggleKeep(id)}
            onDragStart={() => { dragIndex.current = idx; }}
            onDrop={() => {
              if (dragIndex.current === null) return;
              const next = [...ids];
              const [moved] = next.splice(dragIndex.current, 1);
              next.splice(idx, 0, moved);
              setOrder(next);
              dragIndex.current = null;
            }}
          >
            {editingId === id ? <MomentEditor laugh={l} cues={cues} duration={duration} /> : null}
          </MomentRow>
        );
      })}
      <button
        type="button"
        data-reel-add-open
        onClick={() => setOpen((v) => !v)}
        className="flex h-[40px] w-full items-center justify-center rounded-[10px] border border-white/25 text-[14px] text-white"
      >
        {open ? "Hide other moments" : "Add a moment"}
      </button>
      {open && hidden.map((l) => (
        <div key={l.id} data-recap-laugh className="flex items-center gap-2 border-b border-white/10 py-2">
          <button type="button" onClick={() => play(l.id, editOf(l))} className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-[10px] bg-white/10 text-white">▶</button>
          <div className="min-w-0 flex-1">
            <span className="block truncate text-[15px] text-white">{nameOf(l)}</span>
            <span className="block truncate text-[13px] text-white/60">{fmt(l.start)}{titles[l.id] ? " · " + titles[l.id] : ""}</span>
          </div>
          <button type="button" data-recap-keep onClick={() => toggleKeep(l.id)} className="text-[14px] text-white">Add</button>
        </div>
      ))}
      <button type="button" data-recap-find onClick={run} className="text-[13px] font-semibold text-sys-teal underline">Find the laughs again</button>
      <div data-reel-bar className="sticky bottom-0 z-10 space-y-2 border-t border-white/15 bg-sys-gray6 pb-1 pt-2">
        <div className="flex items-center gap-2">
          <span data-reel-total className="flex-1 text-[14px] text-white">{ids.length} moment{ids.length === 1 ? "" : "s"}, {Math.round(total)} second{Math.round(total) === 1 ? "" : "s"}</span>
          <button
            type="button"
            data-reel-fit
            disabled={ids.length === 0}
            onClick={() => fitAll(30)}
            className="h-[36px] border border-white/25 px-3 text-[14px] text-white disabled:opacity-40"
          >
            Fit to 30 s
          </button>
        </div>
        {beforeFit && (
          <button type="button" data-reel-undo-fit onClick={undoFit} className="text-[13px] font-semibold text-sys-teal underline">Undo fit</button>
        )}
        <button
          type="button"
          data-reel-next
          disabled={ids.length === 0}
          onClick={onNext}
          className="h-[44px] w-full rounded-[10px] bg-white text-[15px] font-semibold text-black disabled:opacity-40"
        >
          Next: style
        </button>
      </div>
    </div>
  );
}
