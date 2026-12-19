"use client";
import { Play, Pause, SkipBack, ArrowRightToLine, ArrowLeftToLine, ArrowLeft, ArrowRight, Trash2, Film, Music, Undo2, Scissors, Check, LocateFixed } from "lucide-react";
import { useEditor } from "@/store/editorStore";
import { useTargetClip } from "@/components/panels/shared";
import { engine } from "@/lib/playback/engine";
import { projectDuration } from "@/lib/models/timeline";
import { useChatPreview } from "@/lib/chat/previewDraft";
import { captionsClearedNotice, cutAfter, cutBefore, moveClip, removeClip } from "@/lib/models/clipOps";
import { musicIsCut, removeMusicSelection, removedMusicNotice } from "@/lib/models/musicTrim";
import { removeUpperPiece, closeGapBefore } from "@/lib/models/upper";
import { formatTime, formatTimecode } from "@/lib/utils/time";
import { useRecap } from "@/lib/recap/recapStore";
import { useActiveMoment } from "@/components/timeline/useActiveMoment";
import { deleteActiveMomentPiece, splitActiveMoment } from "@/components/timeline/momentActions";
import { Button } from "@/components/ui/Button";

/** Transport (centre) and clip actions (right), the top row of the timeline card. */
export function TransportBar() {
  const isPlaying = useEditor((s) => s.isPlaying);
  const currentTime = useEditor((s) => s.currentTime);
  const draft = useChatPreview((s) => s.draft);
  const duration = useEditor((s) => {
    if (draft) {
      return projectDuration(draft.clips, draft.uppers ?? []);
    }
    return s.project ? projectDuration(s.project.clips, s.project.uppers ?? []) : 0;
  });
  const clipCount = useEditor((s) => s.project?.clips.length ?? 0);
  const canUndo = useEditor((s) => s.past.length > 0);
  // A Recap moment open on the timeline: every project control steps aside for the moment's own.
  const moment = useActiveMoment();
  const undoMoment = useRecap((s) => s.undoMoment);
  const closeMoment = useRecap((s) => s.closeMoment);
  const canUndoMoment = useRecap((s) => s.history.length > 0);
  const { seek, update, select, setNotice, undo } = useEditor.getState();
  const clip = useTargetClip();
  const music = useEditor((s) => (s.selection?.kind === "music" ? s.project?.music ?? null : null));
  const musicPiece = useEditor((s) => (s.selection?.kind === "music" ? Number(s.selection.id) : 0));
  const music2 = useEditor((s) => (s.selection?.kind === "music2" ? s.project?.music2 ?? null : null));
  const music2Piece = useEditor((s) => (s.selection?.kind === "music2" ? Number(s.selection.id) : 0));
  const index = useEditor((s) => (clip ? s.project!.clips.findIndex((c) => c.id === clip.id) : -1));
  const upper = useEditor((s) =>
    s.selection?.kind === "upper" ? s.project?.uppers?.find((u) => u.clip.id === s.selection!.id) ?? null : null,
  );

  if (moment) {
    const start = moment.edit.pieces[0]?.start ?? moment.laugh.start;
    return (
      <div className="grid h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-3" data-moment-transport>
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-[13px] font-semibold text-sys-orange">Editing a moment</span>
          <Button variant="secondary" size="md" onClick={() => useRecap.getState().showMoment()} title="Zoom and scroll back to the moment" data-moment-show>
            <LocateFixed size={15} /> Show moment
          </Button>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" size="md" onClick={() => splitActiveMoment()} title="Split the moment at the playhead (S)" data-moment-split>
            <Scissors size={15} /> Split
          </Button>
          <Button variant="danger" size="md" onClick={() => deleteActiveMomentPiece()} title="Delete the selected piece (Delete)" data-moment-delete>
            <Trash2 size={15} /> Delete
          </Button>
          <Button variant="secondary" size="md" onClick={undoMoment} disabled={!canUndoMoment} title="Undo the last change to this moment" data-moment-undo>
            <Undo2 size={15} /> Undo
          </Button>
          <Button variant="ghost" size="iconSm" onClick={() => seek(Math.max(0, start))} title="Go to the moment's start">
            <SkipBack size={15} />
          </Button>
          <button
            type="button"
            onClick={() => engine.toggle()}
            disabled={duration === 0}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-sys-blue text-white shadow-md shadow-sys-blue/30 transition-colors hover:bg-brand-400 disabled:opacity-40"
            title="Play / pause (Space)"
          >
            {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
          </button>
          <span className="ml-2 font-mono text-[15px] tabular-nums">
            <span className="font-bold text-sys-blue">{formatTimecode(currentTime)}</span> <span className="text-label-3">/</span> <span className="text-label-2">{formatTime(duration)}</span>
          </span>
          <Button variant="primary" size="md" onClick={closeMoment} title="Finish editing this moment" data-moment-done>
            <Check size={15} /> Done
          </Button>
        </div>
        <div />
      </div>
    );
  }

  return (
    <div className="grid h-11 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-3">
      <div />
      <div className="flex items-center gap-1.5">
        {/* Right by the timeline, so a click that cut the wrong spot is one click to take back. */}
        <Button variant="secondary" size="md" className="mr-1.5" onClick={undo} disabled={!canUndo} title="Undo the last edit (⌘Z)" data-transport-undo>
          <Undo2 size={15} /> Undo
        </Button>
        <Button variant="ghost" size="iconSm" onClick={() => seek(0)} title="Go to start (Home)">
          <SkipBack size={15} />
        </Button>
        <Button
          variant="ghost"
          size="iconSm"
          title="Cut before the playhead"
          disabled={!clip}
          onClick={() => {
            let ok = false;
            update((p) => void (ok = cutBefore(p, useEditor.getState().currentTime)), { ripple: true });
            setNotice(ok ? "Removed everything before the playhead." : "Nothing to cut before the playhead.");
          }}
        >
          <ArrowRightToLine size={15} />
        </Button>
        <button
          type="button"
          onClick={() => engine.toggle()}
          disabled={duration === 0}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-sys-blue text-white shadow-md shadow-sys-blue/30 transition-colors hover:bg-brand-400 disabled:opacity-40"
          title="Play / pause (Space)"
        >
          {isPlaying ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}
        </button>
        <Button
          variant="ghost"
          size="iconSm"
          title="Cut after the playhead"
          disabled={!clip}
          onClick={() => {
            let ok = false;
            update((p) => void (ok = cutAfter(p, useEditor.getState().currentTime)), { ripple: true });
            setNotice(ok ? "Removed everything after the playhead." : "Nothing to cut after the playhead.");
          }}
        >
          <ArrowLeftToLine size={15} />
        </Button>
        <span className="ml-2 font-mono text-[15px] tabular-nums">
          <span className="font-bold text-sys-blue">{formatTimecode(currentTime)}</span> <span className="text-label-3">/</span> <span className="text-label-2">{formatTime(duration)}</span>
        </span>
      </div>
      {/* The clip name gives way (ellipsis) before it ever runs into the time. */}
      <div className="flex min-w-0 items-center justify-end gap-1.5">
        {music && (
          // The music bar is selected: Remove takes out the music (or the piece of it), never the picture or video.
          <>
            <span className="mr-1 flex min-w-0 items-center gap-1.5 text-[13px] text-white/75" title={music.name}>
              <Music size={14} className="shrink-0" />
              <span className="truncate">{music.name}</span>
            </span>
            <Button
              variant="danger"
              size="md"
              className="shrink-0"
              onClick={() => {
                let what = null as "piece" | "song" | null;
                update((p) => void (what = removeMusicSelection(p, musicPiece, "music")));
                select(null);
                if (what) setNotice(removedMusicNotice(what));
              }}
              title={musicIsCut(music) ? "Remove this piece of the music (Delete)" : "Remove the music (Delete)"}
              data-remove-music
            >
              <Trash2 size={15} /> {musicIsCut(music) ? "Remove piece" : "Remove music"}
            </Button>
          </>
        )}
        {music2 && (
          // The second music bar is selected: Remove takes out the second music (or the piece of it), never the first track.
          <>
            <span className="mr-1 flex min-w-0 items-center gap-1.5 text-[13px] text-white/75" title={music2.name}>
              <Music size={14} className="shrink-0" />
              <span className="truncate">{music2.name}</span>
            </span>
            <Button
              variant="danger"
              size="md"
              className="shrink-0"
              onClick={() => {
                let what = null as "piece" | "song" | null;
                update((p) => void (what = removeMusicSelection(p, music2Piece, "music2")));
                select(null);
                if (what) setNotice(removedMusicNotice(what));
              }}
              title={musicIsCut(music2) ? "Remove this piece of the music (Delete)" : "Remove the music (Delete)"}
              data-remove-music
            >
              <Trash2 size={15} /> {musicIsCut(music2) ? "Remove piece" : "Remove music"}
            </Button>
          </>
        )}
        {upper && (
          <>
            <span className="mr-1 flex min-w-0 items-center gap-1.5 text-[13px] text-white/75" title={upper.clip.name}>
              <Film size={14} className="shrink-0" />
              <span className="truncate">{upper.clip.name}</span>
              <span className="shrink-0 text-[11px] text-label-3">VIDEO 02 / AUDIO 02</span>
            </span>
            <Button
              variant="secondary"
              size="md"
              className="shrink-0"
              onClick={() => {
                let ok = false;
                useEditor.getState().update((p) => {
                  const next = closeGapBefore(p.uppers ?? [], upper.clip.id);
                  if (next) {
                    p.uppers = next;
                    ok = true;
                  }
                });
                useEditor.getState().setNotice(ok ? "Closed the gap before this VIDEO 02 piece." : "There is no gap before this piece.");
              }}
              title="Close gap before this piece (G)"
              data-upper-close-gap
            >
              <ArrowLeftToLine size={15} /> Close gap
            </Button>
            <Button
              variant="danger"
              size="md"
              className="shrink-0"
              onClick={() => {
                useEditor.getState().update((p) => void (p.uppers = removeUpperPiece(p.uppers ?? [], upper.clip.id)));
                useEditor.getState().select(null);
              }}
              title="Remove this piece"
              data-upper-header-remove
            >
              <Trash2 size={15} /> Remove
            </Button>
          </>
        )}
        {!music && !upper && clip && (
          <>
            <span className="mr-1 flex min-w-0 items-center gap-1.5 text-[13px] text-white/75" title={clip.name}>
              <Film size={14} className="shrink-0" />
              <span className="truncate">{clip.name}</span>
            </span>
            <Button variant="secondary" size="md" className="shrink-0" disabled={index <= 0} onClick={() => update((p) => void moveClip(p, clip.id, -1), { ripple: true })} title="Move this clip earlier">
              <ArrowLeft size={15} /> Earlier
            </Button>
            <Button variant="secondary" size="md" className="shrink-0" disabled={index < 0 || index >= clipCount - 1} onClick={() => update((p) => void moveClip(p, clip.id, 1), { ripple: true })} title="Move this clip later">
              <ArrowRight size={15} /> Later
            </Button>
            <Button
              variant="danger"
              size="md"
              className="shrink-0"
              onClick={() => {
                let cleared = 0;
                update((p) => void (cleared = removeClip(p, clip.id).clearedCaptions), { ripple: true });
                select(null);
                setNotice(cleared ? captionsClearedNotice(cleared) : "Removed the clip.");
              }}
              title="Remove this clip"
            >
              <Trash2 size={15} /> Remove
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
