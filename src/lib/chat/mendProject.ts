import { rippleTimeline } from "@/lib/models/ripple";
import { layoutClips } from "@/lib/models/timeline";
import type { VideoProject, Clip, CaptionCue, WordTiming } from "@/lib/models/project";
import { wholeSentenceParts } from "@/lib/chat/wholeSentences";
import type { MendTarget } from "@/lib/chat/finishSentence";
import type { Span } from "@/lib/chat/reelRanges";

export interface MendResult {
  moved: { side: "start" | "end"; seconds: number }[];
  cuesAdded: number;
  notes: string[];
}

function makeId(): string {
  return "cue_" + Math.random().toString(36).slice(2, 10);
}

function wordsOverlap(w1: WordTiming, w2: WordTiming): boolean {
  const overlap = Math.min(w1.end, w2.end) - Math.max(w1.start, w2.start);
  const minDur = Math.min(w1.end - w1.start, w2.end - w2.start);
  return overlap > minDur / 2;
}

const EDGE_MERGE_GAP = 0.3;

/** A caption left on one side of a moved piece edge is trimmed there instead of stretching over the restored part. */
function trimCaptionAtEdge(draft: VideoProject, t: number): void {
  for (const cue of draft.cues) {
    if (cue.start < t && t < cue.end) {
      if ((cue.start + cue.end) / 2 < t) {
        cue.end = t;
      } else {
        cue.start = t;
      }
    }
  }
}

/** Writes a word as `to` when its bare form (lower-case letters and digits) matches `from`, keeping punctuation before and after. */
function spellWord(text: string, spell: { from: string; to: string }[]): string {
  if (spell.length === 0) return text;
  const match = /^([^A-Za-z0-9]*)([A-Za-z0-9]+)([^A-Za-z0-9]*)$/.exec(text);
  if (!match) return text;
  const bare = match[2].toLowerCase();
  const pair = spell.find((s) => s.from.toLowerCase() === bare);
  return pair ? match[1] + pair.to + match[3] : text;
}

function isLoneWordCaption(cue: CaptionCue): boolean {
  if (/[.?!]/.test(cue.text)) return false;
  const count = cue.words && cue.words.length > 0 ? cue.words.length : cue.text.trim().split(/\s+/).filter(Boolean).length;
  return count === 1;
}

function wordsForCue(cue: CaptionCue): WordTiming[] {
  if (cue.words && cue.words.length > 0) return cue.words;
  return [{ text: cue.text.trim(), start: cue.start, end: cue.end }];
}

export function mendProject(
  draft: VideoProject,
  targets: MendTarget[],
  heard: { assetId: string; words: WordTiming[] }[],
  opts: { limit?: number; maxWords?: number; spell?: { from: string; to: string }[] } = {}
): MendResult {
  const limit = opts.limit ?? 8;
  const maxWords = opts.maxWords ?? 4;
  const spell = opts.spell ?? [];
  const notes: string[] = [];
  const moved: { side: "start" | "end"; seconds: number }[] = [];
  const restoredSpans: { assetId: string; from: number; to: number; videoEdge: boolean }[] = [];
  const doneTargets = new Set<MendTarget>();

  // A. Resolve targets to clips
  const resolvedTargets: { target: MendTarget; clip: Clip; clipIndex: number }[] = [];
  for (const target of targets) {
    let foundClip: Clip | null = null;
    let foundIndex = -1;
    for (let i = 0; i < draft.clips.length; i++) {
      const clip = draft.clips[i];
      if (clip.assetId !== target.assetId) continue;
      const edge = target.side === "start" ? clip.inPoint : clip.outPoint;
      if (Math.abs(edge - target.source) <= 0.3) {
        foundClip = clip;
        foundIndex = i;
        break;
      }
    }
    if (foundClip) {
      resolvedTargets.push({ target, clip: foundClip, clipIndex: foundIndex });
    }
  }

  // B. Join Rule
  const joinPairs: { left: MendTarget; right: MendTarget }[] = [];
  for (let i = 0; i < targets.length; i++) {
    if (targets[i].side !== "end") continue;
    if (i + 1 < targets.length && targets[i + 1].side === "start") {
      joinPairs.push({ left: targets[i], right: targets[i + 1] });
    }
  }

  for (const pair of joinPairs) {
    if (doneTargets.has(pair.left) || doneTargets.has(pair.right)) continue;

    let leftClip: Clip | null = null;
    let leftIndex = -1;
    for (let i = 0; i < draft.clips.length; i++) {
      const clip = draft.clips[i];
      if (clip.assetId !== pair.left.assetId) continue;
      if (Math.abs(clip.outPoint - pair.left.source) <= 0.3) {
        leftClip = clip;
        leftIndex = i;
        break;
      }
    }

    let rightClip: Clip | null = null;
    let rightIndex = -1;
    for (let i = 0; i < draft.clips.length; i++) {
      const clip = draft.clips[i];
      if (clip.assetId !== pair.right.assetId) continue;
      if (Math.abs(clip.inPoint - pair.right.source) <= 0.3) {
        rightClip = clip;
        rightIndex = i;
        break;
      }
    }

    if (!leftClip || !rightClip) continue;
    if (leftClip.assetId !== rightClip.assetId) continue;
    if (rightIndex !== leftIndex + 1) continue;

    const gap = rightClip.inPoint - leftClip.outPoint;
    if (gap <= 0.05 || gap > limit) continue;

    const assetWords = heard.find((h) => h.assetId === leftClip!.assetId)?.words || [];
    const wordsInGap = assetWords.filter((w) => {
      const mid = (w.start + w.end) / 2;
      return mid > leftClip!.outPoint && mid < rightClip!.inPoint;
    });

    if (wordsInGap.length === 0) {
      doneTargets.add(pair.left);
      doneTargets.add(pair.right);
      continue;
    }

    const rightLayoutBefore = layoutClips(draft.clips)[rightIndex];
    if (rightLayoutBefore) trimCaptionAtEdge(draft, rightLayoutBefore.start);
    const base = structuredClone(draft);
    const oldRInPoint = rightClip.inPoint;
    rightClip.inPoint = leftClip.outPoint;
    rippleTimeline(base, draft);
    moved.push({ side: "start", seconds: gap });
    restoredSpans.push({ assetId: leftClip.assetId, from: leftClip.outPoint, to: oldRInPoint, videoEdge: false });
    doneTargets.add(pair.left);
    doneTargets.add(pair.right);
  }

  // C. Individual Targets
  for (const { target, clip, clipIndex } of resolvedTargets) {
    if (doneTargets.has(target)) continue;

    const assetWords = heard.find((h) => h.assetId === target.assetId)?.words || [];
    if (assetWords.length === 0) {
      notes.push("Could not hear the original there.");
      continue;
    }

    const span: Span = { from: clip.inPoint, to: clip.outPoint };
    const clock = (t: number) => t.toFixed(2);
    const offer = wholeSentenceParts([span], assetWords, clock, limit);
    const offeredPart = offer.parts[0];

    if (target.side === "start") {
      if (offeredPart.from >= clip.inPoint) {
        notes.push(`No sentence starts within ${limit} seconds before that cut.`);
      } else {
        const wanted = offeredPart.from - 0.1;
        if (wanted < clip.inPoint - 0.05) {
          let newInPoint = Math.max(0, wanted);
          
          // Check previous clip constraint
          if (clipIndex > 0) {
            const prevClip = draft.clips[clipIndex - 1];
            if (prevClip.assetId === clip.assetId && prevClip.outPoint <= clip.inPoint) {
              newInPoint = Math.max(newInPoint, prevClip.outPoint);
            }
          }

          if (newInPoint < clip.inPoint - 0.05) {
            const layoutBefore = layoutClips(draft.clips)[clipIndex];
            if (layoutBefore) trimCaptionAtEdge(draft, layoutBefore.start);
            // A hook banner sitting at the very start stays on the opening when the first piece grows earlier.
            const openingOverlays =
              clipIndex === 0
                ? draft.overlays
                    .map((o, index) => ({ index, id: o.id, start: o.start, length: o.end - o.start }))
                    .filter((o) => o.start < 0.05)
                : [];
            const base = structuredClone(draft);
            const oldInPoint = clip.inPoint;
            clip.inPoint = newInPoint;
            rippleTimeline(base, draft);
            if (openingOverlays.length > 0) {
              const layoutsNow = layoutClips(draft.clips);
              const videoEnd = layoutsNow.length > 0 ? layoutsNow[layoutsNow.length - 1].end : 0;
              for (const kept of openingOverlays) {
                const overlay = draft.overlays[kept.index];
                if (!overlay || overlay.id !== kept.id) continue;
                overlay.start = 0;
                overlay.end = Math.min(kept.length, videoEnd);
              }
            }
            const seconds = oldInPoint - newInPoint;
            moved.push({ side: "start", seconds });
            restoredSpans.push({ assetId: clip.assetId, from: newInPoint, to: oldInPoint, videoEdge: clipIndex === 0 });
          } else {
             notes.push(`No sentence starts within ${limit} seconds before that cut.`);
          }
        } else {
          notes.push(`No sentence starts within ${limit} seconds before that cut.`);
        }
      }
    } else {
      // side === "end"
      if (offeredPart.to <= clip.outPoint) {
        notes.push(`No sentence ends within ${limit} seconds after that cut.`);
      } else {
        const wanted = offeredPart.to + 0.2;
        if (wanted > clip.outPoint + 0.05) {
          let newOutPoint = Math.min(clip.duration, wanted);

          // Check next clip constraint
          if (clipIndex < draft.clips.length - 1) {
            const nextClip = draft.clips[clipIndex + 1];
            if (nextClip.assetId === clip.assetId && nextClip.inPoint >= clip.outPoint) {
              newOutPoint = Math.min(newOutPoint, nextClip.inPoint);
            }
          }

          if (newOutPoint > clip.outPoint + 0.05) {
            const layoutBefore = layoutClips(draft.clips)[clipIndex];
            if (layoutBefore) trimCaptionAtEdge(draft, layoutBefore.end);
            const base = structuredClone(draft);
            const oldOutPoint = clip.outPoint;
            clip.outPoint = newOutPoint;
            rippleTimeline(base, draft);
            const seconds = newOutPoint - oldOutPoint;
            moved.push({ side: "end", seconds });
            restoredSpans.push({
              assetId: clip.assetId,
              from: oldOutPoint,
              to: newOutPoint,
              videoEdge: clipIndex === draft.clips.length - 1,
            });
          } else {
             notes.push(`No sentence ends within ${limit} seconds after that cut.`);
          }
        } else {
          notes.push(`No sentence ends within ${limit} seconds after that cut.`);
        }
      }
    }
  }

  // D. Captions
  const layouts = layoutClips(draft.clips);
  const newCues: CaptionCue[] = [];
  const tidyNewCues = new Set<CaptionCue>();
  const existingWords: WordTiming[] = [];
  for (const cue of draft.cues) {
    if (cue.words) {
      existingWords.push(...cue.words);
    }
  }

  for (const span of restoredSpans) {
    const layout = layouts.find((l) => l.clip.assetId === span.assetId && l.clip.inPoint <= span.from && l.clip.outPoint >= span.to);
    if (!layout) continue;

    const assetWords = heard.find((h) => h.assetId === span.assetId)?.words || [];
    const wordsInSpan = assetWords.filter((w) => {
      const mid = (w.start + w.end) / 2;
      return mid >= span.from && mid <= span.to;
    });

    // Heard words are in the asset's own time, captions on the timeline: compare on the timeline.
    const onTimeline = (w: WordTiming): WordTiming => ({
      text: w.text,
      start: layout.start + (w.start - layout.clip.inPoint) / layout.clip.speed,
      end: layout.start + (w.end - layout.clip.inPoint) / layout.clip.speed,
    });
    const wordsToAdd: WordTiming[] = [];
    for (const w of wordsInSpan) {
      const overlapsExisting = existingWords.some((ew) => wordsOverlap(onTimeline(w), ew));
      if (!overlapsExisting) {
        wordsToAdd.push(w);
      }
    }

    if (wordsToAdd.length === 0) continue;

    // Group words
    let currentGroup: WordTiming[] = [];
    const groups: WordTiming[][] = [];

    for (let i = 0; i < wordsToAdd.length; i++) {
      const w = wordsToAdd[i];
      currentGroup.push(w);

      const isLast = i === wordsToAdd.length - 1;
      const endsSentence = /[.?!]$/.test(w.text);
      const nextWord = wordsToAdd[i + 1];
      const bigGap = nextWord && nextWord.start - w.end > 0.6;
      const groupFull = currentGroup.length >= maxWords;

      if (isLast || endsSentence || bigGap || groupFull) {
        groups.push(currentGroup);
        currentGroup = [];
      }
    }

    for (const group of groups) {
      if (group.length === 0) continue;
      
      const timelineWords: WordTiming[] = group.map((w) => {
        const tStart = layout.start + (w.start - layout.clip.inPoint) / layout.clip.speed;
        const tEnd = layout.start + (w.end - layout.clip.inPoint) / layout.clip.speed;
        return {
          text: spellWord(w.text, spell),
          start: tStart,
          end: tEnd,
        };
      });

      const cue: CaptionCue = {
        id: makeId(),
        start: timelineWords[0].start,
        end: timelineWords[timelineWords.length - 1].end,
        text: timelineWords.map((w) => w.text).join(" "),
        words: timelineWords,
      };
      if (span.videoEdge) tidyNewCues.add(cue);
      newCues.push(cue);
    }
  }

  if (newCues.length > 0) {
    // At the very start or end of the video, a one-word caption left next to the restored part
    // belongs with the new caption beside it.
    const removed = new Set<CaptionCue>();
    for (const cue of newCues) {
      if (!tidyNewCues.has(cue)) continue;
      let merged = true;
      while (merged) {
        merged = false;
        const before = draft.cues
          .filter((c) => !removed.has(c) && isLoneWordCaption(c) && c.end <= cue.start + 1e-6 && cue.start - c.end <= EDGE_MERGE_GAP)
          .sort((a, b) => b.end - a.end)[0];
        if (before) {
          cue.text = `${before.text.trim()} ${cue.text}`;
          cue.words = [...wordsForCue(before), ...(cue.words ?? [])];
          cue.start = before.start;
          removed.add(before);
          merged = true;
          continue;
        }
        const after = draft.cues
          .filter((c) => !removed.has(c) && isLoneWordCaption(c) && c.start >= cue.end - 1e-6 && c.start - cue.end <= EDGE_MERGE_GAP)
          .sort((a, b) => a.start - b.start)[0];
        if (after) {
          cue.text = `${cue.text} ${after.text.trim()}`;
          cue.words = [...(cue.words ?? []), ...wordsForCue(after)];
          cue.end = after.end;
          removed.add(after);
          merged = true;
        }
      }
    }
    if (removed.size > 0) {
      draft.cues = draft.cues.filter((c) => !removed.has(c));
    }
    draft.cues.push(...newCues);
    draft.cues.sort((a, b) => a.start - b.start);
  }

  return {
    moved,
    cuesAdded: newCues.length,
    notes,
  };
}
