import type { VideoProject, TextOverlay } from "@/lib/models/project";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { removeClip, moveClip } from "@/lib/models/clipOps";
import { layoutClips } from "@/lib/models/timeline";
import { rippleTimeline } from "@/lib/models/ripple";
import { findWords } from "@/lib/chat/findWords";
import { cutRange, teaserToFront } from "@/lib/coach/edits";
import { putBanner } from "@/lib/coach/banner";
import { mergeRanges, type Range } from "@/lib/chat/transcriptCuts";
import { zoomRange } from "@/lib/chat/zoomRange";
import { timeAfterCuts, type Span } from "@/lib/chat/reelRanges";
import { countOverlaps, fixOverlaps } from "@/lib/captions/fixOverlaps";
import { applyMore } from "@/lib/chat/more";

export function overlaysInside(project: VideoProject, clipId: string): TextOverlay[] {
  const layouts = layoutClips(project.clips);
  const layout = layouts.find((l) => l.clip.id === clipId);
  if (!layout) return [];
  const clipStart = layout.start;
  const clipEnd = layout.end;
  return project.overlays.filter((o) => {
    if (o.kind !== "text") return false;
    const overlapStart = Math.max(o.start, clipStart);
    const overlapEnd = Math.min(o.end, clipEnd);
    const overlap = overlapEnd - overlapStart;
    const overlayDuration = o.end - o.start;
    if (overlayDuration <= 0) return false;
    return overlap > overlayDuration / 2;
  }) as TextOverlay[];
}

export function applyChanges(draft: VideoProject, changes: PlannedChange[]): number {
  let skippedCuts = 0;
  const before = structuredClone(draft);
  const byType = (t: PlannedChange["type"]) => changes.filter((c) => c.type === t);

  const removedIds = new Set<string>();
  for (const c of byType("remove_piece")) {
    if (c.type !== "remove_piece") continue;
    removedIds.add(c.clipId);
  }

  const overlaysToRemove = new Set<string>();
  for (const id of removedIds) {
    const inside = overlaysInside(before, id);
    for (const o of inside) {
      overlaysToRemove.add(o.id);
    }
  }

  for (const c of byType("trim_piece")) {
    if (c.type !== "trim_piece") continue;
    const clip = draft.clips.find((cl) => cl.id === c.clipId);
    if (!clip) continue;
    clip.inPoint += c.start * clip.speed;
    clip.outPoint -= c.end * clip.speed;
  }

  for (const c of byType("move_piece")) {
    if (c.type !== "move_piece") continue;
    const targetIndex = c.to - 1;
    while (true) {
      const currentIndex = draft.clips.findIndex((cl) => cl.id === c.clipId);
      if (currentIndex === -1) break;
      if (currentIndex === targetIndex) break;
      if (currentIndex === draft.clips.length - 1 && targetIndex > currentIndex) break;
      if (currentIndex === 0 && targetIndex < currentIndex) break;
      
      const dir = currentIndex < targetIndex ? 1 : -1;
      if (!moveClip(draft, c.clipId, dir)) break;
    }
  }

  for (const c of byType("remove_piece")) {
    if (c.type !== "remove_piece") continue;
    removeClip(draft, c.clipId);
  }

  const hasStructuralChange = 
    byType("trim_piece").length > 0 || 
    byType("remove_piece").length > 0 || 
    byType("move_piece").length > 0;

  if (hasStructuralChange) {
    rippleTimeline(before, draft);
  }

  if (overlaysToRemove.size > 0) {
    draft.overlays = draft.overlays.filter((o) => !overlaysToRemove.has(o.id));
  }

  for (const c of byType("set_text")) {
    if (c.type !== "set_text") continue;
    const overlay = draft.overlays.find((o) => o.id === c.overlayId);
    if (overlay && overlay.kind === "text") {
      (overlay as TextOverlay).text = c.words;
    }
  }

  for (const c of byType("fix_caption")) {
    if (c.type !== "fix_caption") continue;
    const cue = draft.cues.find((cu) => cu.id === c.cueId);
    if (!cue) continue;
    const idx = findWords(cue.text, c.from);
    if (idx === -1) continue;
    const newText = cue.text.slice(0, idx) + c.to + cue.text.slice(idx + c.from.length);
    cue.text = newText;
    if (cue.words) {
      const newWords = newText.split(/\s+/).filter((w) => w.length > 0);
      if (newWords.length === cue.words.length) {
        cue.words = cue.words.map((w, i) => ({ ...w, text: newWords[i] }));
      } else {
        delete cue.words;
      }
    }
  }

  for (const c of byType("music_volume")) {
    if (c.type !== "music_volume") continue;
    if (draft.music) {
      draft.music.volume = c.percent / 100;
    }
  }

  if (byType("voice_loud").length > 0) {
    for (const clip of draft.clips) {
      if (clip.hasAudio) {
        clip.audioFx = "loud";
      }
    }
  }

  for (const c of byType("caption_size")) {
    if (c.type !== "caption_size") continue;
    draft.subtitleStyle = { ...draft.subtitleStyle, sizeScale: c.scale };
  }

  for (const c of byType("zoom_laugh")) {
    if (c.type !== "zoom_laugh") continue;
    zoomRange(draft, c.from, c.to);
  }

  const allRanges: Range[] = [];
  for (const c of changes) {
    if (c.type === "cut_words" || c.type === "cut_fillers" || c.type === "tighten_pauses" || c.type === "keep_laughs" || c.type === "fit_length") {
      allRanges.push(...c.ranges);
    } else if (c.type === "cut_start") {
      allRanges.push({ from: 0, to: c.seconds });
    }
  }

  let mergedCuts: Span[] = [];
  if (allRanges.length > 0) {
    const merged = mergeRanges(allRanges);
    mergedCuts = merged;
    const sorted = [...merged].sort((a, b) => b.from - a.from);
    for (const r of sorted) {
      if (!cutRange(draft, r.from, r.to)) skippedCuts++;
    }
  }

  for (const c of byType("open_with_laugh")) {
    if (c.type !== "open_with_laugh") continue;
    
    let adjFrom = c.from;
    let adjTo = c.to;

    // Adjust from/to if they are strictly inside a merged cut
    for (const cut of mergedCuts) {
      if (adjFrom > cut.from && adjFrom < cut.to) {
        adjFrom = cut.to;
      }
      if (adjTo > cut.from && adjTo < cut.to) {
        adjTo = cut.from;
      }
    }

    const newFrom = timeAfterCuts(adjFrom, mergedCuts);
    const newTo = timeAfterCuts(adjTo, mergedCuts);
    if (newFrom === null || newTo === null) continue;
    if (newTo - newFrom < 1) continue;
    teaserToFront(draft, newFrom, newTo);
  }

  const addTitleChanges = byType("add_title");
  if (addTitleChanges.length > 0) {
    const c = addTitleChanges[0];
    if (c.type === "add_title") {
      const layouts = layoutClips(draft.clips);
      const duration = layouts.reduce((max, l) => Math.max(max, l.end), 0);
      putBanner(draft, c.words, false, duration, "chest");
    }
  }

  applyMore(draft, changes);

  if (countOverlaps(draft.cues) > countOverlaps(before.cues)) {
    draft.cues = fixOverlaps(draft.cues);
  }

  return skippedCuts;
}
