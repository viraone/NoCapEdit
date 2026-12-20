import type { CaptionCue, Clip, VideoProject } from "@/lib/models/project";
import { removeClip, splitClipAt } from "@/lib/models/clipOps";
import { layoutClips } from "@/lib/models/timeline";
import { rippleTimeline } from "@/lib/models/ripple";
import { uid } from "@/lib/utils/id";

/**
 * Removes the timeline range [from, to] from the video.
 * Mutates the draft project and returns true when it changed it.
 */
export function cutRange(draft: VideoProject, from: number, to: number): boolean {
  const layouts = layoutClips(draft.clips);
  if (!layouts.length) return false;
  const oldLength = layouts[layouts.length - 1].end;

  const rawStart = Math.max(0, Math.min(from, oldLength));
  const rawEnd = Math.max(0, Math.min(to, oldLength));
  const EPS = 1e-3;
  const fadeDur = (transition: Clip["transition"]) =>
    transition.type !== "none" && transition.duration > 0 ? transition.duration : 0;

  const finish = (base: VideoProject, work: VideoProject, expectedLength: number): boolean => {
    rippleTimeline(base, work);
    const newLayouts = layoutClips(work.clips);
    const newLength = newLayouts.length ? newLayouts[newLayouts.length - 1].end : 0;
    const maxFade = Math.max(0, ...draft.clips.map((c) => c.transition?.duration ?? 0));
    if (Math.abs(newLength - expectedLength) > 0.3 + maxFade) return false;
    draft.clips = work.clips;
    draft.cues = work.cues;
    draft.overlays = work.overlays;
    draft.voiceovers = work.voiceovers;
    if (work.uppers) draft.uppers = work.uppers;
    if (work.music2) draft.music2 = work.music2;
    return true;
  };

  // Cut ends inside clip N's fade-out, leaving only fade behind: end N at the cut
  // start and keep its transition instead of leaving a fade-only stub. Only used
  // when the minimum-length guards hold; otherwise fall through to the old path.
  const fadeOut = layouts.find((l) => {
    if (l.transitionIn <= 0 || l.index <= 0) return false;
    const n = layouts[l.index - 1];
    return rawEnd >= l.start - EPS && rawEnd <= l.start + l.transitionIn + EPS && rawStart > n.start && rawStart < l.start;
  });
  if (fadeOut) {
    const n = layouts[fadeOut.index - 1];
    const remaining = rawStart - n.start;
    const fadeInDur = n.index > 0 ? fadeDur(layouts[n.index - 1].clip.transition) : 0;
    const shift = Math.max(0, rawEnd - fadeOut.start);
    const canTrim =
      rawEnd - rawStart >= 0.2 &&
      oldLength - (rawEnd - rawStart) >= 0.5 &&
      remaining >= Math.max(fadeDur(n.clip.transition), fadeInDur) + 0.2 &&
      fadeOut.duration - shift >= fadeDur(n.clip.transition) + 0.2;
    if (canTrim) {
      const base = structuredClone(draft);
      const work = structuredClone(draft);
      const nClip = work.clips.find((c) => c.id === n.clip.id)!;
      nClip.outPoint = n.clip.inPoint + remaining * (n.clip.speed || 1);
      const n1Clip = work.clips.find((c) => c.id === fadeOut.clip.id)!;
      n1Clip.inPoint += shift * (n1Clip.speed || 1);
      if (finish(base, work, oldLength - (rawEnd - rawStart))) return true;
    }
  }

  // Mirror: cut starts inside clip N's fade-in, leaving only fade before it:
  // start N at the cut end and trim clip N-1 by the part of the cut inside the fade.
  // Same: only when the guards hold, else the old path below.
  const fadeIn = layouts.find((l) => {
    if (l.transitionIn <= 0 || l.index <= 0) return false;
    const oe = l.start + l.transitionIn;
    return rawStart > l.start && rawStart <= oe + EPS && rawEnd >= oe && rawEnd < l.end;
  });
  if (fadeIn) {
    const n = fadeIn;
    const prev = layouts[n.index - 1];
    const remaining = n.end - rawEnd;
    const hasNext = n.index < layouts.length - 1;
    const fadeNeed = Math.max(fadeDur(prev.clip.transition), hasNext ? fadeDur(n.clip.transition) : 0);
    const oe = n.start + n.transitionIn;
    const part = Math.max(0, Math.min(rawEnd, oe) - Math.max(rawStart, n.start));
    const canTrim =
      rawEnd - rawStart >= 0.2 &&
      oldLength - (rawEnd - rawStart) >= 0.5 &&
      remaining >= fadeNeed + 0.2 &&
      prev.duration - part >= fadeDur(prev.clip.transition) + 0.2;
    if (canTrim) {
      const base = structuredClone(draft);
      const work = structuredClone(draft);
      const nClip = work.clips.find((c) => c.id === n.clip.id)!;
      nClip.inPoint = n.clip.inPoint + (rawEnd - n.start) * (n.clip.speed || 1);
      const prevClip = work.clips.find((c) => c.id === prev.clip.id)!;
      prevClip.outPoint = prev.clip.outPoint - part * (prev.clip.speed || 1);
      if (finish(base, work, oldLength - (rawEnd - rawStart))) return true;
    }
  }

  let start = rawStart;
  let end = rawEnd;
  for (const l of layouts) {
    if (l.transitionIn > 0) {
      const os = l.start;
      const oe = l.start + l.transitionIn;
      if (start > os && start < oe) start = oe + 0.001;
      if (end > os && end < oe) end = os - 0.001;
    }
  }

  const holder = (t: number) => layouts.filter((l) => l.start <= t).pop();
  const startClip = holder(start);
  const endClip = holder(end);
  if (!startClip || !endClip) return false;

  if (startClip && start > startClip.start && start - startClip.start < 0.1 && startClip.transitionIn === 0) {
    start = startClip.start;
  }
  if (endClip && end < endClip.end && endClip.end - end < 0.1 && endClip.transitionOut === 0) {
    end = endClip.end;
  }

  if (end - start < 0.2) return false;
  if (oldLength - (end - start) < 0.5) return false;

  const base = structuredClone(draft);
  const work = structuredClone(draft);
  const sameClip = startClip.clip.id === endClip.clip.id;

  // Helper to check if a split is needed (not within 0.05s of an edge)
  const needsSplit = (time: number) => {
    const currentLayouts = layoutClips(work.clips);
    const loc = currentLayouts.find(l => time > l.start && time < l.end);
    if (!loc) return false;
    if (Math.abs(time - loc.start) < 0.05 || Math.abs(time - loc.end) < 0.05) return false;
    return true;
  };

  const endSplit = needsSplit(end);
  if (endSplit && splitClipAt(work, end) === null) return false;
  let startPieceId: string | null = null;
  const startSplit = needsSplit(start);
  if (startSplit) {
    startPieceId = splitClipAt(work, start);
    if (startPieceId === null) return false;
  }

  const toRemove = new Set<string>();
  for (const l of layouts) {
    if (l.start >= start - 0.06 && l.end <= end + 0.06) {
      toRemove.add(l.clip.id);
    }
  }
  if (startPieceId) toRemove.add(startPieceId);
  if (endSplit && (!sameClip || !startSplit)) toRemove.add(endClip.clip.id);
  if (toRemove.size === 0) return false;
  for (const id of toRemove) removeClip(work, id);

  return finish(base, work, oldLength - (end - start));
}

/**
 * COPIES a short range to the very front as a teaser.
 * Mutates the draft project and returns true when it changed it.
 */
export function teaserToFront(draft: VideoProject, from: number, to: number): boolean {
  const layouts = layoutClips(draft.clips);
  if (!layouts.length) return false;
  
  const start = Math.max(0, from);
  const end = Math.min(to, layouts[layouts.length - 1].end);
  
  if (end - start < 0.5) return false;
  if (start < 0.05) return false;

  const mid = (start + end) / 2;
  const targetLayout = layouts.find(l => mid >= l.start && mid <= l.end);
  if (!targetLayout) return false;
  
  // Clamp from/to to that piece
  const pieceStart = targetLayout.start;
  const pieceEnd = targetLayout.end;
  const clampedStart = Math.max(start, pieceStart);
  const clampedEnd = Math.min(end, pieceEnd);
  
  if (clampedEnd - clampedStart < 0.5) return false;
  if (clampedStart < 0.05) return false;

  const base = structuredClone(draft);
  
  const clip = targetLayout.clip;
  const speed = clip.speed || 1;
  
  // Calculate source times for the range
  // source = inPoint + (time - piece start) * speed
  const srcStart = clip.inPoint + (clampedStart - pieceStart) * speed;
  const srcEnd = clip.inPoint + (clampedEnd - pieceStart) * speed;
  
  const teaserLength = clampedEnd - clampedStart;
  
  // Create the copy
  const newClip = structuredClone(clip);
  newClip.id = uid("clip");
  newClip.inPoint = srcStart;
  newClip.outPoint = srcEnd;
  
  // "with no transition into the next piece if the clip type has a field for that which would change the length"
  // In this codebase, `transition` is on the clip and defines the transition *into* the next clip.
  // If we place this at the front, it transitions into the old first clip.
  // The spec says "no transition into the next piece... which would change the length".
  // Transitions usually overlap clips, shortening the total timeline.
  // To ensure the teaser length is exactly `teaserLength` and doesn't get shortened by a transition,
  // we should disable the transition on the new clip.
  if (newClip.transition) {
    newClip.transition = { type: "none", duration: newClip.transition.duration };
  }
  
  // Place first
  draft.clips.unshift(newClip);
  
  // Ripple the timeline to move existing captions/overlays
  // Note: rippleTimeline expects `base` (before) and `next` (after).
  // We modified `draft` by adding the clip.
  // rippleTimeline will shift everything after time 0 by `teaserLength`?
  // Let's check how rippleTimeline works. It maps times from base layout to next layout.
  // Since we inserted a clip at the start, the old clips are shifted right.
  // rippleTimeline should handle moving the existing cues to their new positions.
  rippleTimeline(base, draft);
  for (const o of draft.overlays) {
    const baseOverlay = base.overlays.find(bo => bo.id === o.id);
    if (baseOverlay && baseOverlay.start < 0.05) {
      o.start = 0;
    }
  }
  
  // Now add copies of every base caption cue that overlaps the range [clampedStart, clampedEnd]
  const overlappingCues = base.cues.filter(c => c.end > clampedStart && c.start < clampedEnd);
  
  const newCues: CaptionCue[] = [];
  
  for (const cue of overlappingCues) {
    // Shift times so that range `from` (clampedStart) becomes 0
    const shift = clampedStart;
    let newStart = cue.start - shift;
    let newEnd = cue.end - shift;
    
    // Clip to [0, teaserLength]
    newStart = Math.max(0, newStart);
    newEnd = Math.min(teaserLength, newEnd);
    
    if (newEnd - newStart < 0.01) continue; // Skip tiny fragments
    
    const newCue: CaptionCue = {
      ...structuredClone(cue),
      id: uid("cue"),
      start: newStart,
      end: newEnd,
    };
    
    if (cue.words) {
      const keptWords = [];
      for (const w of cue.words) {
        let wStart = w.start - shift;
        let wEnd = w.end - shift;
        
        // Clip word times
        wStart = Math.max(0, wStart);
        wEnd = Math.min(teaserLength, wEnd);
        
        if (wEnd - wStart > 0.01) {
          keptWords.push({
            ...w,
            start: wStart,
            end: wEnd,
          });
        }
      }
      
      if (keptWords.length > 0) {
        newCue.words = keptWords;
        newCue.text = keptWords.map(w => w.text).join(" ");
        delete newCue.translatedText;
      } else {
        // If no words kept, maybe drop the cue? Or keep text?
        // Spec: "words outside are dropped and the text becomes the kept words joined with a space"
        // If all words dropped, text becomes empty?
        // Usually if no words, we might drop the cue or keep it with empty text.
        // Let's drop it if no words remain, as it's likely noise.
        continue;
      }
    }
    
    newCues.push(newCue);
  }
  
  // Add new cues to draft
  draft.cues.push(...newCues);
  
  // Sort cues by start
  draft.cues.sort((a, b) => a.start - b.start);
  
  return true;
}
