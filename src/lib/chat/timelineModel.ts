import type { VideoProject, Clip } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { musicLayout } from "@/lib/models/musicTrim";

export interface TimelinePiece {
  clipId: string;
  number: number;
  name: string;
  start: number;
  end: number;
  still: boolean;
  clip: Clip;
}

export function timelinePieces(project: VideoProject): TimelinePiece[] {
  const layouts = layoutClips(project.clips);
  return layouts.map((l, i) => ({
    clipId: l.clip.id,
    number: i + 1,
    name: l.clip.name,
    start: l.start,
    end: l.end,
    still: l.clip.still === true,
    clip: l.clip,
  }));
}

export function pieceAtTime(pieces: TimelinePiece[], t: number): TimelinePiece | null {
  if (!pieces.length) return null;
  if (t < 0) return pieces[0];
  let last = pieces[0];
  for (const p of pieces) {
    if (p.start <= t) last = p;
    else break;
  }
  return last;
}

export interface SoundSpan {
  clipId: string;
  assetId: string;
  start: number;
  end: number;
  inPoint: number;
  outPoint: number;
}

export function soundSpans(pieces: TimelinePiece[]): SoundSpan[] {
  const out: SoundSpan[] = [];
  for (const p of pieces) {
    if (p.clip.hasAudio && !p.still) {
      out.push({
        clipId: p.clipId,
        assetId: p.clip.audioAssetId ?? p.clip.assetId,
        start: p.start,
        end: p.end,
        inPoint: p.clip.inPoint,
        outPoint: p.clip.outPoint,
      });
    }
  }
  return out;
}

export interface CaptionSpan {
  id: string;
  start: number;
  end: number;
  text: string;
}

export function captionSpans(project: VideoProject): CaptionSpan[] {
  return project.cues
    .map((c) => ({ id: c.id, start: c.start, end: c.end, text: c.text }))
    .sort((a, b) => a.start - b.start);
}

export interface WordSpan {
  id: string;
  start: number;
  end: number;
  words: string;
}

export function wordSpans(project: VideoProject): WordSpan[] {
  const out: WordSpan[] = [];
  for (const o of project.overlays) {
    if (o.kind === "text") {
      const collapsed = o.text.replace(/\s+/g, " ").trim();
      if (collapsed) {
        out.push({ id: o.id, start: o.start, end: o.end, words: collapsed });
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

export interface MusicSpan {
  start: number;
  end: number;
  from: number;
  to: number;
}

export interface MusicInfo {
  name: string;
  assetId: string;
  volume: number;
  spans: MusicSpan[];
}

export function musicSpans(project: VideoProject, duration: number): MusicInfo | null {
  const m = project.music;
  if (!m) return null;
  
  const layout = musicLayout(m);
  const spans: MusicSpan[] = [];
  
  for (const l of layout) {
    if (l.start >= duration) continue;
    
    let end = l.end;
    let to = l.piece.to;
    
    if (end > duration) {
      const diff = end - duration;
      end = duration;
      to -= diff;
    }
    
    spans.push({
      start: l.start,
      end,
      from: l.piece.from,
      to,
    });
  }
  
  return {
    name: m.name,
    assetId: m.assetId,
    volume: m.volume,
    spans,
  };
}

export interface Tick {
  t: number;
  label: string;
}

export function rulerTicks(duration: number, width: number): Tick[] {
  if (duration <= 0 || width <= 0) return [];
  
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
  let step = 600;
  for (const s of steps) {
    if ((s / duration) * width >= 56) {
      step = s;
      break;
    }
  }
  
  const ticks: Tick[] = [];
  for (let t = 0; t <= duration; t += step) {
    const m = Math.floor(t / 60);
    const s = t % 60;
    let label: string;
    if (step === 0.5) {
      label = `${m}:${s.toFixed(1).padStart(4, "0")}`;
    } else {
      label = `${m}:${Math.floor(s).toString().padStart(2, "0")}`;
    }
    ticks.push({ t, label });
  }
  return ticks;
}

export function timeAtX(x: number, width: number, duration: number): number {
  if (width <= 0) return 0;
  const t = (x / width) * duration;
  return Math.min(duration, Math.max(0, t));
}

export function maxZoom(width: number): number {
  if (width <= 0) return 1;
  for (let z = 8; z >= 1; z--) {
    if (width * z <= 12000) return z;
  }
  return 1;
}
