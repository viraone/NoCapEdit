import type { VideoProject } from "@/lib/models/project";
import { layoutClips } from "@/lib/models/timeline";
import { splitClipAt } from "@/lib/models/clipOps";
import { uid } from "@/lib/utils/id";
import { buildCues, CAPTION_RULES } from "@/lib/speech/captionBuilder";
import type { SourceWord } from "@/lib/coach/findQuote";

export type AddSegment = { start: number; end: number; pan: { x: number; y: number } };

/** Inserts a stretch of the original video into the reel at a reel time. */
export function insertPiece(
  draft: VideoProject,
  piece: { at: number; segments: AddSegment[]; words: SourceWord[] },
  maxWords?: number
): string[] | null {
  const { at: rawAt, segments, words } = piece;
  const initialLayouts = layoutClips(draft.clips);
  const reelEnd = initialLayouts.length ? initialLayouts[initialLayouts.length - 1].end : 0;

  // Step 1: validate inputs
  if (draft.clips.length === 0 || segments.length === 0) return null;
  if (segments.some((s) => s.end - s.start < 0.1)) return null;
  if (rawAt < -0.05 || rawAt > reelEnd + 0.05) return null;
  const at = Math.max(0, Math.min(rawAt, reelEnd));

  // Step 2: snapshot for rollback
  const hadCues = draft.cues.length > 0;
  const snap = structuredClone(draft);

  // Fade join: `at` falls inside the transition overlap between clip A and clip B.
  const layouts = layoutClips(draft.clips);
  const fadeIndex = layouts.findIndex(
    (a, i) =>
      i < layouts.length - 1 &&
      a.transitionOut > 0 &&
      at >= layouts[i + 1].start - 0.05 &&
      at <= a.end + 0.05
  );
  const fadeA = fadeIndex >= 0 ? layouts[fadeIndex] : null;
  const fadeB = fadeIndex >= 0 ? layouts[fadeIndex + 1] : null;

  // Step 3: template = clip whose layout end is within 0.05 of at, else containing, else first
  const template =
    fadeA ??
    layouts.find((l) => Math.abs(l.end - at) <= 0.05) ??
    layouts.find((l) => at >= l.start && at <= l.end) ??
    layouts[0];

  // Step 4: split at `at` when it falls strictly inside a clip (never at a fade)
  const inside = fadeA ? undefined : layouts.find((l) => at > l.start + 0.05 && at < l.end - 0.05);
  if (inside && splitClipAt(draft, at) === null) {
    Object.assign(draft, snap);
    return null;
  }

  // Step 5: insert position = number of layouts whose end <= at + 0.05 (at a fade: before B)
  const afterSplit = layoutClips(draft.clips);
  const pos = fadeA ? fadeIndex + 1 : afterSplit.filter((l) => l.end <= at + 0.05).length;

  // Step 6: build new clips from the template
  const newClips = segments.map((seg) => {
    const c = structuredClone(template.clip);
    c.id = uid("clip");
    c.inPoint = seg.start;
    c.outPoint = seg.end;
    c.speed = 1;
    c.zoom = 1;
    c.pan = { x: seg.pan.x, y: seg.pan.y };
    c.reframe = null;
    c.transition = { ...template.clip.transition, type: "none" };
    delete (c as unknown as Record<string, unknown>).feedbackNotches;
    return c;
  });
  draft.clips.splice(pos, 0, ...newClips);

  // Step 7: transitions around the insertion
  if (pos > 0) {
    const prev = draft.clips[pos - 1];
    if (fadeA) {
      // A keeps its fade into the first new clip; the last new clip fades into B.
      // A join touching a new clip shorter than the fade + 0.2 s becomes a plain cut.
      const fadeType = fadeA.clip.transition.type;
      const fadeDur = fadeA.clip.transition.duration;
      const first = newClips[0];
      const last = newClips[newClips.length - 1];
      if (first.outPoint - first.inPoint < fadeDur + 0.2 && prev.transition) {
        prev.transition = { ...prev.transition, type: "none" };
      }
      if (last.outPoint - last.inPoint < fadeDur + 0.2) {
        last.transition = { ...last.transition, type: "none" };
      } else {
        last.transition = { ...last.transition, type: fadeType, duration: fadeDur };
      }
    } else if (prev.transition) {
      prev.transition = { ...prev.transition, type: "none" };
    }
  }

  // Step 8: shift later cues, overlays and voiceovers
  const L = segments.reduce((sum, s) => sum + (s.end - s.start), 0);
  let captionAt = at;
  let timelineShift = L;
  let fadeCue: { shift: number; threshold: number; bStart: number } | null = null;
  if (fadeA && fadeB) {
    const nowLayouts = layoutClips(draft.clips);
    const bNow = nowLayouts.find((l) => l.clip.id === fadeB.clip.id);
    const firstNow = nowLayouts.find((l) => l.clip.id === newClips[0].id);
    if (bNow && firstNow) {
      timelineShift = bNow.start - fadeB.start;
      captionAt = firstNow.start;
      fadeCue = {
        shift: timelineShift,
        threshold: fadeB.start + fadeB.transitionIn - 0.25,
        bStart: fadeB.start,
      };
    }
  }
  const newCues: typeof draft.cues = [];
  if (fadeCue) {
    // At a fade, cues follow their clip whole: B's (and later) move with B, A's stay.
    const fc = fadeCue;
    for (const cue of draft.cues) {
      const ws = cue.words ?? [];
      const afterB = ws.filter((w) => w.start >= fc.bStart).length;
      if (cue.start >= fc.threshold || (ws.length > 0 && afterB > ws.length / 2)) {
        cue.start += fc.shift;
        cue.end += fc.shift;
        if (cue.words) for (const w of cue.words) { w.start += fc.shift; w.end += fc.shift; }
      }
    }
  } else {
    for (const cue of draft.cues) {
      if (cue.start >= at - 0.05) {
        cue.start += L;
        cue.end += L;
        if (cue.words) for (const w of cue.words) { w.start += L; w.end += L; }
      } else if (cue.end > at + 0.05) {
        // Straddling cue: cue.start < at < cue.end
        if (cue.words && cue.words.length > 0) {
          const before = cue.words.filter((w) => w.start < at - 0.01);
          const after = cue.words.filter((w) => w.start >= at - 0.01);
          if (after.length === 0) {
            cue.end = Math.min(cue.end, at);
          } else if (before.length === 0) {
            cue.start += L;
            cue.end += L;
            for (const w of cue.words) { w.start += L; w.end += L; }
          } else {
            cue.words = before;
            cue.text = before.map((w) => w.text).join(" ");
            cue.end = Math.min(before[before.length - 1].end, at);
            const newWords = after.map((w) => ({ ...w, start: w.start + L, end: w.end + L }));
            const newCue = {
              ...cue,
              id: uid("cue"),
              words: newWords,
              text: newWords.map((w) => w.text).join(" "),
              start: newWords[0].start,
              end: newWords[newWords.length - 1].end,
            };
            newCues.push(newCue);
          }
        } else {
          cue.end = at;
        }
      }
    }
  }
  draft.cues.push(...newCues);
  draft.cues.sort((a, b) => a.start - b.start);
  for (const o of draft.overlays) {
    if (o.start >= at - 0.05) { o.start += timelineShift; o.end += timelineShift; }
    else if (o.end > at + 0.05) { o.end += timelineShift; }
  }
  for (const v of draft.voiceovers) {
    if (v.start >= at - 0.05) v.start += timelineShift;
  }
  if (draft.uppers) {
    for (const u of draft.uppers) {
      if (u.start >= at - 0.05) u.start += timelineShift;
    }
  }
  if (draft.music2 && draft.music2.startAt !== undefined && draft.music2.startAt >= at - 0.05) {
    draft.music2.startAt += timelineShift;
  }

  // Step 9: captions for the inserted words
  if (hadCues && words.length > 0) {
    const lengths = segments.map((s) => s.end - s.start);
    const cumStarts: number[] = [];
    let acc = 0;
    for (let i = 0; i < segments.length; i++) {
      cumStarts.push(acc);
      acc += lengths[i];
    }
    const endAt = captionAt + L;
    const mapTime = (t: number): number => {
      if (t < segments[0].start) return captionAt;
      if (t > segments[segments.length - 1].end) return endAt;
      for (let i = 0; i < segments.length; i++) {
        if (t >= segments[i].start && t <= segments[i].end) {
          return captionAt + cumStarts[i] + (t - segments[i].start);
        }
        if (i < segments.length - 1 && t > segments[i].end && t < segments[i + 1].start) {
          return captionAt + cumStarts[i + 1];
        }
      }
      return endAt;
    };
    const raw = words
      .map((w) => ({ text: w.text, start: mapTime(w.start), end: mapTime(w.end) }))
      .filter((w) => w.start < endAt - 0.01)
      .map((w) => ({
        text: w.text,
        start: w.start,
        end: Math.min(endAt, Math.max(w.start + 0.05, w.end)),
      }));
    const cues = buildCues(raw, { ...CAPTION_RULES, maxWords: maxWords ?? CAPTION_RULES.maxWords });
    for (let i = 0; i < cues.length; i++) {
      cues[i].end = Math.min(cues[i].end, endAt);
      if (i < cues.length - 1) {
        cues[i].end = Math.min(cues[i].end, cues[i + 1].start);
      }
    }
    draft.cues.push(...cues);
    draft.cues.sort((a, b) => a.start - b.start);
  }
  if (fadeCue) {
    draft.cues.sort((a, b) => a.start - b.start);
    for (let i = 0; i < draft.cues.length - 1; i++) {
      if (draft.cues[i].end > draft.cues[i + 1].start) {
        draft.cues[i].end = draft.cues[i + 1].start;
      }
    }
  }

  return newClips.map((c) => c.id);
}
