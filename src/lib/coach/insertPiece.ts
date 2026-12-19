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

  // Step 3: template = clip whose layout end is within 0.05 of at, else containing, else first
  const layouts = layoutClips(draft.clips);
  const template =
    layouts.find((l) => Math.abs(l.end - at) <= 0.05) ??
    layouts.find((l) => at >= l.start && at <= l.end) ??
    layouts[0];

  // Step 4: split at `at` when it falls strictly inside a clip
  const inside = layouts.find((l) => at > l.start + 0.05 && at < l.end - 0.05);
  if (inside && splitClipAt(draft, at) === null) {
    Object.assign(draft, snap);
    return null;
  }

  // Step 5: insert position = number of layouts whose end <= at + 0.05
  const afterSplit = layoutClips(draft.clips);
  const pos = afterSplit.filter((l) => l.end <= at + 0.05).length;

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

  // Step 7: disable transition on the clip just before the insertion
  if (pos > 0) {
    const prev = draft.clips[pos - 1];
    if (prev.transition) prev.transition = { ...prev.transition, type: "none" };
  }

  // Step 8: shift later cues, overlays and voiceovers by L
  const L = segments.reduce((sum, s) => sum + (s.end - s.start), 0);
  const newCues: typeof draft.cues = [];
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
  draft.cues.push(...newCues);
  draft.cues.sort((a, b) => a.start - b.start);
  for (const o of draft.overlays) {
    if (o.start >= at - 0.05) { o.start += L; o.end += L; }
    else if (o.end > at + 0.05) { o.end += L; }
  }
  for (const v of draft.voiceovers) {
    if (v.start >= at - 0.05) v.start += L;
  }
  if (draft.uppers) {
    for (const u of draft.uppers) {
      if (u.start >= at - 0.05) u.start += L;
    }
  }
  if (draft.music2 && draft.music2.startAt !== undefined && draft.music2.startAt >= at - 0.05) {
    draft.music2.startAt += L;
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
    const mapTime = (t: number): number => {
      if (t < segments[0].start) return at;
      if (t > segments[segments.length - 1].end) return at + L;
      for (let i = 0; i < segments.length; i++) {
        if (t >= segments[i].start && t <= segments[i].end) {
          return at + cumStarts[i] + (t - segments[i].start);
        }
        if (i < segments.length - 1 && t > segments[i].end && t < segments[i + 1].start) {
          return at + cumStarts[i + 1];
        }
      }
      return at + L;
    };
    const raw = words
      .map((w) => ({ text: w.text, start: mapTime(w.start), end: mapTime(w.end) }))
      .filter((w) => w.start < at + L - 0.01)
      .map((w) => ({
        text: w.text,
        start: w.start,
        end: Math.min(at + L, Math.max(w.start + 0.05, w.end)),
      }));
    const cues = buildCues(raw, { ...CAPTION_RULES, maxWords: maxWords ?? CAPTION_RULES.maxWords });
    for (let i = 0; i < cues.length; i++) {
      cues[i].end = Math.min(cues[i].end, at + L);
      if (i < cues.length - 1) {
        cues[i].end = Math.min(cues[i].end, cues[i + 1].start);
      }
    }
    draft.cues.push(...cues);
    draft.cues.sort((a, b) => a.start - b.start);
  }

  return newClips.map((c) => c.id);
}
