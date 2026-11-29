"use client";
import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useProject } from "../shared";
import { layoutClips } from "@/lib/models/timeline";
import { useRecap } from "@/lib/recap/recapStore";
import { findSets } from "@/lib/recap/performers";
import { ReelPreview } from "./ReelPreview";
import { HookStep } from "../HookStep";
import { FileButton } from "../FileButton";
import { EndPhoto } from "../PhotoBoxes";
import { LookPicker } from "../LookPicker";
import { EndPreview } from "./EndPreview";

function Section({ id, title, summary, children }: { id: string; title: string; summary: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" data-reel-section={id} aria-expanded={open} className="flex w-full items-center gap-3 border-b border-white/10 py-2.5 text-left" onClick={() => setOpen((v) => !v)}>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold text-white">{title}</span>
          <span className="block truncate text-[13px] text-white/60">{summary}</span>
        </span>
        {open ? <ChevronDown size={16} className="shrink-0" /> : <ChevronRight size={16} className="shrink-0" />}
      </button>
      {open && <div className="space-y-2 py-2">{children}</div>}
    </div>
  );
}

export function StyleStep({ onMake }: { onMake: () => void }) {
  const project = useProject();
  const clips = project?.clips ?? [];
  const cues = project?.cues ?? [];
  const duration = layoutClips(clips).reduce((max, l) => Math.max(max, l.end), 0);
  const sets = findSets(cues, duration);

  const laughs = useRecap((s) => s.laughs);
  const kept = useRecap((s) => s.kept);
  const polish = useRecap((s) => s.polish);
  const setPolish = useRecap((s) => s.setPolish);
  const song = useRecap((s) => s.song);
  const songError = useRecap((s) => s.songError);
  const loadSong = useRecap((s) => s.loadSong);
  const addSong = useRecap((s) => s.addSong);
  const removeSong = useRecap((s) => s.removeSong);
  const closing = useRecap((s) => s.closing);
  const setClosing = useRecap((s) => s.setClosing);
  const making = useRecap((s) => s.making);
  const openerJob = useRecap((s) => s.openerJob);

  const [names, setNames] = useState<string[]>([]);
  const setName = (i: number, value: string) => setNames((prev) => { const next = [...prev]; next[i] = value; return next; });

  useEffect(() => { void loadSong(); }, [loadSong]);

  const inputCls = "h-[40px] w-full rounded-[10px] border border-white/40 bg-black px-3 text-[15px] text-white";

  return (
    <div className="space-y-2">
      <ReelPreview />
      <HookStep laughs={laughs ?? []} sets={sets} cues={cues} />
      <Section id="music" title="Music" summary={song && polish.music ? song.name : "None"}>
        <FileButton label="Choose a song" accept="audio/*" data-recap-song-file aria-label="Choose a song" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void addSong(file); }} />
        {song && (
          <div className="flex items-center gap-2">
            <label className="flex min-w-0 flex-1 items-center gap-2 text-[14px] text-white">
              <input type="checkbox" className="h-4 w-4 shrink-0" checked={polish.music} onChange={(e) => setPolish({ music: e.target.checked })} data-recap-music />
              <span className="min-w-0 flex-1 truncate">{song.name}</span>
            </label>
            <button type="button" data-recap-song-remove onClick={() => void removeSong()} className="shrink-0 text-[14px] text-white underline">Remove</button>
          </div>
        )}
        <p className="text-[14px] text-white/60">Plays low under talking, up at the start and end.</p>
        <p className="text-[14px] text-white/60">Use royalty-free music: Instagram can mute well-known songs.</p>
        {songError && <p className="rf-read-note rf-error">{songError}</p>}
      </Section>
      <Section id="ending" title="Ending" summary={closing}>
        <input type="text" data-recap-closing value={closing} onChange={(e) => setClosing(e.target.value)} className={inputCls} />
        <label className="flex items-center gap-2 text-[14px] text-white">
          <input type="checkbox" className="h-4 w-4" checked={polish.endCard} onChange={(e) => setPolish({ endCard: e.target.checked })} data-recap-endcard />
          End card
        </label>
        {polish.endCard && (
          <>
            <input type="text" data-recap-enddetails aria-label="Next show date and place" placeholder="Next show: date and place" value={polish.endDetails} onChange={(e) => setPolish({ endDetails: e.target.value })} className={inputCls} />
            <EndPhoto />
            <LookPicker value={polish.endStyle} onPick={(id) => setPolish({ endStyle: id })} attr="data-recap-end-style" />
            <EndPreview />
          </>
        )}
      </Section>
      <Section id="options" title="Options" summary="Style, volume, names">
        <label className="flex items-center gap-2 text-[14px] text-white">
          <input type="checkbox" className="h-4 w-4" checked={polish.punchy} onChange={(e) => setPolish({ punchy: e.target.checked })} data-recap-punchy />
          Big text, closer picture
        </label>
        <label className="flex items-center gap-2 text-[14px] text-white">
          <input type="checkbox" className="h-4 w-4" checked={polish.evenVolume} onChange={(e) => setPolish({ evenVolume: e.target.checked })} data-recap-even />
          Even out the volume
        </label>
        <label className="flex items-center gap-2 text-[14px] text-white">
          <input type="checkbox" className="h-4 w-4" checked={polish.punchIn} onChange={(e) => setPolish({ punchIn: e.target.checked })} data-recap-punchin />
          Zoom in on the punchline
        </label>
        <p className="text-[15px] font-semibold text-white">Performer names</p>
        {sets.map((set, i) => (
          <input key={i} type="text" value={names[i] ?? set.name} onChange={(e) => setName(i, e.target.value)} className={inputCls} />
        ))}
      </Section>
      <div data-reel-bar className="sticky bottom-0 z-10 border-t border-white/15 bg-sys-gray6 pb-1 pt-2">
        <button type="button" data-recap-make className="h-[44px] w-full rounded-[10px] bg-white text-[15px] font-semibold text-black disabled:opacity-40" disabled={kept.length === 0 || !!making || !!openerJob} onClick={onMake}>Make my reel</button>
      </div>
    </div>
  );
}
