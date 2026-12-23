/**
 * Keeps captions, text, stickers and voice-overs on the same picture when
 * the clip sequence changes. Everything on the timeline is stored in
 * project seconds, and an edit that trims, cuts, splits, speeds up, reorders
 * or removes clips moves the picture under those seconds. rippleTimeline
 * maps each timed thing from where it sat in `base` (the project before the
 * edit, or before the drag began) to where that moment of video now is in
 * `next`, going through the clip and source time it was on. Captions of
 * moments that were cut away go with them; text, stickers and voice-overs
 * slide to the nearest surviving moment instead of vanishing.
 */
import type { CaptionCue, Clip, Keyframe, Overlay, UpperClip, VideoProject, Voiceover, WordTiming } from "./project";
import { findLayout, layoutClips, locateFrame, toProjectTime, toSourceTime, type ClipLayout } from "./timeline";
import { clamp } from "@/lib/utils/math";
import { retimeUpper, upperLength } from "./upper";

const EPS = 1e-6;
/** Shortest caption kept after a cut, seconds. */
export const MIN_CUE = 0.1;
/** A caption starting in a fade that ends more than this after it belongs to the incoming clip, seconds. */
const FADE_TAIL = 0.25;
const round = (t: number) => Math.round(t * 1e4) / 1e4;
/** Past the video's end by more than this (a millisecond, well over what `round` can add) is really past it. */
const PAST_END = 1e-3;

export interface MappedTime {
  time: number;
  /** The clip that now shows the moment; its span bounds anything that lost its own moment. */
  layout: ClipLayout;
}

type TimeMapper = (from: ClipLayout[], to: ClipLayout[], t: number, side?: "start" | "end") => MappedTime | null;

/**
 * Where project time `t` of the `from` layout sits in the `to` layout, or
 * null when the clip it was on is gone. A moment trimmed away lands on the
 * nearest edge of what its clip still shows. The end of a span is looked up
 * a hair earlier, so an end that sits exactly on a clip boundary belongs to
 * the clip before it.
 */
export function mapTime(from: ClipLayout[], to: ClipLayout[], t: number, side: "start" | "end" = "start"): MappedTime | null {
  if (!from.length || !to.length) return null;
  const oldEnd = from[from.length - 1].end;
  const newEnd = to[to.length - 1].end;
  // Past the end of the video: keep the same distance past the new end.
  if (t > oldEnd + PAST_END) return { time: round(t + (newEnd - oldEnd)), layout: to[to.length - 1] };
  const at = Math.max(0, side === "end" ? t - 1e-4 : t);
  const loc = locateFrame(from, at);
  if (!loc) return null;
  const src = loc.primary;
  const s = toSourceTime(src, Math.max(0, t));
  const holds = (l: ClipLayout) => l.clip.assetId === src.clip.assetId && s >= l.clip.inPoint - EPS && s <= l.clip.outPoint + EPS;
  const same = findLayout(to, src.clip.id);
  // The same clip while it still shows the moment, else any clip on the same file that does (the other half of a split).
  const dst = same && holds(same) ? same : (to.find(holds) ?? same);
  if (!dst) return null;
  return { time: round(toProjectTime(dst, clamp(s, dst.clip.inPoint, dst.clip.outPoint))), layout: dst };
}

/**
 * True when every clip now between a span's two ends was already between them:
 * the span ran across a very short piece before the change and still does
 * (a caption starting exactly on a join, then a 0.2 s piece, then the next one).
 */
function sameBetween(from: ClipLayout[], to: ClipLayout[], start: number, end: number, a: ClipLayout, b: ClipLayout): boolean {
  const x = locateFrame(from, Math.max(0, start))?.primary;
  const y = locateFrame(from, Math.max(0, end - 1e-4))?.primary;
  const ia = to.indexOf(a);
  const ib = to.indexOf(b);
  if (!x || !y || ia < 0 || ib <= ia) return false;
  const was = new Set(from.slice(from.indexOf(x) + 1, from.indexOf(y)).map((l) => l.clip.id));
  return to.slice(ia + 1, ib).every((l) => was.has(l.clip.id));
}

/**
 * Where a span now sits, or null when both its ends were on clips that are
 * gone. A span that lost one end keeps to the clip of the other; one whose
 * ends no longer sit on neighbouring clips keeps to the clip it starts on.
 */
export function mapSpan(from: ClipLayout[], to: ClipLayout[], start: number, end: number, map: TimeMapper = mapTime): { start: number; end: number } | null {
  const a = map(from, to, start, "start");
  const b = map(from, to, end, "end");
  if (!a && !b) return null;
  let s = a ? a.time : b!.layout.start;
  let e = b ? b.time : a!.layout.end;
  if (a && b && b.layout.index !== a.layout.index && b.layout.index !== a.layout.index + 1 && !sameBetween(from, to, start, end, a.layout, b.layout)) {
    e = a.layout.end;
  }
  s = round(s);
  e = round(e);
  return { start: s, end: e };
}

/** Maps `t` through the outgoing clip of a fade, or null when that clip (or that moment of it) is gone. */
function mapOutgoing(out: ClipLayout, to: ClipLayout[], t: number): MappedTime | null {
  const s = toSourceTime(out, Math.max(0, t));
  const dst = findLayout(to, out.clip.id);
  if (!dst || s < dst.clip.inPoint - EPS || s > dst.clip.outPoint + EPS) return null;
  return { time: round(toProjectTime(dst, clamp(s, dst.clip.inPoint, dst.clip.outPoint))), layout: dst };
}

function mapCaptionTime(
  from: ClipLayout[],
  to: ClipLayout[],
  t: number,
  side: "start" | "end" = "start",
  cue?: CaptionCue,
): MappedTime | null {
  if (!from.length || !to.length) return null;
  const at = Math.max(0, side === "end" ? t - 1e-4 : t);
  const loc = locateFrame(from, at);
  const out = loc?.secondary;
  const startAt = cue ? Math.max(0, cue.start) : 0;
  // A moment inside a fade belongs to the clip that was playing alone when its cue started:
  // a cue that began before the fade is the outgoing clip's, even when the incoming clip survives.
  if (cue && loc && out && at >= loc.primary.start - EPS && at <= out.end + EPS && startAt < loc.primary.start - EPS) {
    return mapOutgoing(out, to, t);
  }
  const direct = mapTime(from, to, t, side);
  if (direct) return direct;
  if (!loc || !out) return null;
  if (at < loc.primary.start - EPS || at > out.end + EPS) return null;
  if (cue && startAt >= loc.primary.start - EPS && startAt <= out.end + EPS && cue.end > out.end + FADE_TAIL) {
    return null;
  }
  return mapOutgoing(out, to, t);
}

function captionMapper(cue: CaptionCue): TimeMapper {
  return (from, to, t, side) => mapCaptionTime(from, to, t, side, cue);
}

function rippleCue(from: ClipLayout[], to: ClipLayout[], c: CaptionCue): CaptionCue | null {
  const map = captionMapper(c);
  const span = mapSpan(from, to, c.start, c.end, map);
  if (!span || span.end - span.start < MIN_CUE) return null;
  const next: CaptionCue = { ...c, start: span.start, end: span.end };
  if (c.words) {
    const kept = c.words
      .map((w) => {
        const ws = mapSpan(from, to, w.start, w.end, map);
        return ws ? { ...w, start: clamp(ws.start, span.start, span.end), end: clamp(ws.end, span.start, span.end) } : null;
      })
      .filter((w): w is WordTiming => !!w && w.end - w.start > EPS);
    next.words = kept;
    // Words that were cut away leave the caption's text too (as Magic Cut does); a translation no longer matches.
    if (kept.length < c.words.length && kept.length) {
      next.text = kept.map((w) => w.text).join(" ");
      delete next.translatedText;
    }
    // If all words were cut but the timings are trustworthy (at least one word overlapped the cue's own span),
    // the caption is removed entirely rather than staying on screen with the full text of the cut words.
    // This requires that every word was really cut away (mapSpan returns null or a zero-length span for every word).
    if (c.words.length > 0 && kept.length === 0 && c.words.some((w) => w.end > c.start && w.start < c.end)) {
      const allWordsCut = c.words.every((w) => {
        const ws = mapSpan(from, to, w.start, w.end, map);
        return ws === null || ws.start === ws.end;
      });
      if (allWordsCut) {
        return null;
      }
    }
  }
  return next;
}

function rippleOverlay(from: ClipLayout[], to: ClipLayout[], o: Overlay): Overlay {
  const next = structuredClone(o);
  const span = mapSpan(from, to, o.start, o.end);
  if (span) {
    next.start = span.start;
    next.end = Math.max(span.start + MIN_CUE, span.end);
  }
  if (next.track) {
    const keyframes = next.track.keyframes
      .map((k) => {
        const m = mapTime(from, to, k.t, "start");
        return m ? { ...k, t: m.time } : null;
      })
      .filter((k): k is Keyframe => !!k)
      .sort((x, y) => x.t - y.t);
    next.track = keyframes.length ? { ...next.track, keyframes } : null;
  }
  return next;
}

function rippleVoiceover(from: ClipLayout[], to: ClipLayout[], v: Voiceover): Voiceover {
  // Like B-roll: one whose start was cut away moves to the cut, never stays at its old time.
  return { ...v, start: slide(from, to, v.start, "start") };
}

function slide(from: ClipLayout[], to: ClipLayout[], t: number, side: "start" | "end"): number {
  const m = mapTime(from, to, t, side);
  if (m) return m.time;
  const layouts = [...from].sort((a, b) => b.end - a.end);
  for (const l of layouts) {
    if (l.end <= t + EPS) {
      const m2 = mapTime(from, to, l.end, "end");
      if (m2) return m2.time;
    }
  }
  return 0;
}

function rippleUppers(from: ClipLayout[], to: ClipLayout[], baseUppers: UpperClip[], nextUppers: UpperClip[]): UpperClip[] {
  const result = nextUppers.map((u) => {
    const b = baseUppers.find((bu) => bu.clip.id === u.clip.id);
    if (!b) return u;
    const len = upperLength(b.clip);
    const newStart = slide(from, to, b.start, "start");
    const newEnd = slide(from, to, b.start + len, "end");
    let end: number;
    if (0.05 <= newEnd - newStart && newEnd - newStart < len - 0.01) {
      end = newEnd;
    } else {
      end = newStart + len;
    }
    const merged: UpperClip = {
      ...u,
      clip: {
        ...u.clip,
        inPoint: b.clip.inPoint,
        outPoint: b.clip.outPoint,
      },
    };
    return retimeUpper(merged, newStart, end);
  });
  const sorted = [...result].sort((a, b) => a.start - b.start);
  for (let i = 0; i < sorted.length - 1; i++) {
    const cur = sorted[i];
    const next = sorted[i + 1];
    const curEnd = cur.start + upperLength(cur.clip);
    if (curEnd > next.start + EPS && next.start >= cur.start + 0.1) {
      const idx = result.indexOf(cur);
      if (idx !== -1) result[idx] = retimeUpper(cur, cur.start, next.start);
    }
  }
  return result;
}

/**
 * Moves captions timed for the `from` clips onto the `to` clips: what a
 * caption job needs when the video was trimmed or cut while it ran, since
 * its words are placed on the clips as they were when it started. The same
 * sequence gives the cues back unchanged; cues of moments cut away are dropped.
 */
export function rippleCues(from: Clip[], to: Clip[], cues: CaptionCue[]): CaptionCue[] {
  const a = layoutClips(from);
  const b = layoutClips(to);
  if (!a.length || !b.length || sameSequence(a, b)) return cues;
  return cues
    .flatMap((c) => {
      const r = rippleCue(a, b, c);
      return r ? [r] : [];
    })
    .sort((x, y) => x.start - y.start);
}

/** True when every clip shows the same source range at the same place, so nothing on the timeline has moved. */
export function sameSequence(from: ClipLayout[], to: ClipLayout[]): boolean {
  return (
    from.length === to.length &&
    from.every((l, i) => {
      const m = to[i];
      return (
        l.clip.id === m.clip.id &&
        l.clip.assetId === m.clip.assetId &&
        Math.abs(l.start - m.start) < EPS &&
        Math.abs(l.end - m.end) < EPS &&
        l.clip.inPoint === m.clip.inPoint &&
        l.clip.outPoint === m.clip.outPoint &&
        l.clip.speed === m.clip.speed
      );
    })
  );
}

/**
 * Replaces the captions, text, stickers and voice-overs of `next` with those
 * of `base`, moved onto the clips of `next`. When the clip sequence is the
 * same they are copied as they are (a drag that came back to where it
 * began gets its originals back). Returns whether anything moved. `base` is
 * never changed.
 */
export function rippleTimeline(base: VideoProject, next: VideoProject): boolean {
  const from = layoutClips(base.clips);
  const to = layoutClips(next.clips);
  if (!from.length) return false;
  if (sameSequence(from, to)) {
    next.cues = structuredClone(base.cues);
    next.overlays = structuredClone(base.overlays);
    next.voiceovers = structuredClone(base.voiceovers);
    if (base.uppers && next.uppers) {
      const baseIds = new Set(base.uppers.map((u) => u.clip.id));
      const nextIds = new Set(next.uppers.map((u) => u.clip.id));
      const sameIds = baseIds.size === nextIds.size && [...baseIds].every((id) => nextIds.has(id));
      if (sameIds) {
        next.uppers = structuredClone(base.uppers);
      }
    }
    if (base.music2 && next.music2 && base.music2.assetId === next.music2.assetId) {
      if (base.music2.startAt !== undefined) {
        next.music2.startAt = base.music2.startAt;
      } else {
        delete next.music2.startAt;
      }
    }
    return false;
  }
  next.cues = base.cues
    .flatMap((c) => {
      const r = rippleCue(from, to, c);
      return r ? [r] : [];
    })
    .sort((x, y) => x.start - y.start);
  next.overlays = base.overlays.map((o) => rippleOverlay(from, to, o));
  next.voiceovers = base.voiceovers.map((v) => rippleVoiceover(from, to, v));
  if (base.uppers && next.uppers) {
    next.uppers = rippleUppers(from, to, base.uppers, next.uppers);
  }
  if (base.music2 && next.music2 && base.music2.assetId === next.music2.assetId && base.music2.startAt !== undefined) {
    const newStart = slide(from, to, base.music2.startAt, "start");
    if (newStart === 0) {
      delete next.music2.startAt;
    } else {
      next.music2.startAt = newStart;
    }
  }
  return true;
}
