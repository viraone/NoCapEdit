"use client";
import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useRecap } from "@/lib/recap/recapStore";
import { LENGTH_CHOICES, fitEditsFor, fitMoments, ownCutIds, END_CARD_SECONDS } from "@/lib/recap/polish";
import { PHOTO_SECONDS } from "@/lib/recap/photos";
import type { MomentEdit } from "@/lib/recap/momentEdits";
import type { Cue } from "@/lib/recap/trailerRanges";
import type { Laugh } from "@/lib/recap/findLaughs";
import { EndPhoto } from "./PhotoBoxes";

export function TrailerSettings() {
  const [open, setOpen] = useState(false);
  const polish = useRecap((s) => s.polish);
  const setPolish = useRecap((s) => s.setPolish);
  const song = useRecap((s) => s.song);
  const songError = useRecap((s) => s.songError);
  const loadSong = useRecap((s) => s.loadSong);
  const addSong = useRecap((s) => s.addSong);
  const removeSong = useRecap((s) => s.removeSong);

  useEffect(() => {
    void loadSong();
  }, [loadSong]);

  const summary = [
    polish.length ? `${polish.length} s` : "Full length",
    polish.punchy ? "Punchy" : "Plain",
    song && polish.music ? "Music" : "No music",
  ].join(" · ");

  return (
    <div className="flex min-h-0 flex-col gap-2" data-recap-look>
      <button
        type="button"
        data-recap-look-toggle
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex h-[40px] w-full shrink-0 items-center justify-between gap-2 rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] font-semibold text-white"
      >
        <span className="min-w-0 flex-1 truncate text-left">Look: {summary}</span>
        {open ? <ChevronUp size={16} className="shrink-0" /> : <ChevronDown size={16} className="shrink-0" />}
      </button>

      {open && (
        <div className="space-y-3 rounded-[10px] border border-sys-gray4 bg-sys-gray5/60 p-3">
          <div className="space-y-1.5">
            <p className="text-[15px] font-semibold text-white">Trailer length</p>
            <div className="grid grid-cols-4 gap-2">
              {LENGTH_CHOICES.map((n) => (
                <Button
                  key={n}
                  variant={polish.length === n ? "primary" : "secondary"}
                  size="bar"
                  className="w-full !px-1"
                  aria-pressed={polish.length === n}
                  data-recap-length={n}
                  onClick={() => setPolish({ length: n })}
                >
                  {n === 0 ? "Full" : `${n} s`}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-[15px] text-white">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={polish.punchy}
                onChange={(e) => setPolish({ punchy: e.target.checked })}
                data-recap-punchy
              />
              Punchy style: big text, closer picture
            </label>
            <label className="flex items-center gap-2 text-[15px] text-white">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={polish.evenVolume}
                onChange={(e) => setPolish({ evenVolume: e.target.checked })}
                data-recap-even
              />
              Even out the volume
            </label>
            <label className="flex items-center gap-2 text-[15px] text-white">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={polish.punchIn}
                onChange={(e) => setPolish({ punchIn: e.target.checked })}
                data-recap-punchin
              />
              Zoom in on the punchline
            </label>
            <label className="flex items-center gap-2 text-[15px] text-white">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={polish.endCard}
                onChange={(e) => setPolish({ endCard: e.target.checked })}
                data-recap-endcard
              />
              End card
            </label>
          </div>

          {polish.endCard && (
            <div className="space-y-1.5">
              <input
                type="text"
                data-recap-enddetails
                aria-label="Next show date and place"
                placeholder="Next show: date and place"
                value={polish.endDetails}
                onChange={(e) => setPolish({ endDetails: e.target.value })}
                className="h-[40px] w-full rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] text-white placeholder:text-label-2"
              />
              <p className="text-[14px] text-label-2">The closing line is its headline.</p>
              <EndPhoto />
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[15px] font-semibold text-white">Music</p>
            {song ? (
              <div className="flex items-center gap-2">
                <label className="flex min-w-0 flex-1 items-center gap-2 text-[15px] text-white">
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0"
                    checked={polish.music}
                    onChange={(e) => setPolish({ music: e.target.checked })}
                    data-recap-music
                  />
                  <span className="min-w-0 flex-1 truncate">{song.name}</span>
                </label>
                <Button variant="outline" size="bar" data-recap-song-remove onClick={() => void removeSong()}>
                  Remove
                </Button>
              </div>
            ) : (
              <input
                type="file"
                accept="audio/*"
                data-recap-song-file
                aria-label="Choose a song"
                className="w-full text-[14px] text-label-2"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void addSong(file);
                }}
              />
            )}
            <p className="text-[14px] text-label-2">
              Plays low under talking, up at the start and end. Use royalty-free music: Instagram can mute well-known songs.
            </p>
            {songError && <p className="rf-read-note rf-error">{songError}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function TrailerCount({
  kept,
  edits,
  cues,
  duration,
  openingMoment,
  fullSeconds,
}: {
  kept: Laugh[];
  edits: Record<string, MomentEdit>;
  cues: Cue[];
  duration: number;
  openingMoment: string | null;
  fullSeconds: number;
}) {
  const polish = useRecap((s) => s.polish);
  const setPolish = useRecap((s) => s.setPolish);
  const shotSeconds = useRecap((s) => s.shotSeconds);
  const opener = useRecap((s) => s.opener);
  const photos = useRecap((s) => s.photos);

  if (kept.length === 0) {
    return (
      <p className="text-[14px] text-label-2" data-recap-count>
        Add a moment to start your trailer
      </p>
    );
  }

  const extra = (opener && shotSeconds > 0 ? shotSeconds : 0) + photos.length * PHOTO_SECONDS + (polish.endCard ? END_CARD_SECONDS : 0);
  const fit =
    polish.length > 0
      ? fitMoments(kept, fitEditsFor(polish, edits), cues, duration, polish.length, extra, openingMoment)
      : null;
  const own = polish.length > 0 ? ownCutIds(kept.map((k) => k.id), edits).length : 0;

  return (
    <div className="space-y-1">
      <p className="text-[14px] text-label-2" data-recap-count>
        {fit
          ? `${fit.ids.length} in the trailer, about ${Math.round(fit.seconds)} s${fit.dropped ? ` (${fit.dropped} left out to fit)` : ""}`
          : `${kept.length} in the trailer, about ${Math.round(fullSeconds + extra)} s`}
      </p>
      {own > 0 && (
        <p className="text-[14px] text-label-2" data-recap-own>
          {polish.keepMine ? `${own} ${own === 1 ? "uses" : "use"} your own start and end, so ${polish.length} s leaves ${own === 1 ? "it" : "them"} alone.` : "Your own start and end are set aside, not deleted."}{" "}
          <button type="button" className="font-semibold text-white underline" data-recap-own-toggle onClick={() => setPolish({ keepMine: !polish.keepMine })}>
            {polish.keepMine ? "Shorten them too" : "Use mine again"}
          </button>
        </p>
      )}
    </div>
  );
}
