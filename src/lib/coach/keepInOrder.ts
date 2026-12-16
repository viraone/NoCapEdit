import type { VideoProject } from "@/lib/models/project";
import { keepPieces } from "@/lib/coach/keepPieces";
import { moveRangeToFront } from "@/lib/coach/moveToFront";
import { fitBanner } from "@/lib/coach/bannerFit";

export function keepInOrder(
  draft: VideoProject,
  parts: { start: number; end: number }[],
  sequence: number[],
  screenWords?: string
): boolean {
  // Validate parts: non-empty, sorted by start, non-overlapping
  if (!Array.isArray(parts) || parts.length === 0) return false;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.end <= p.start) return false;
    if (i > 0) {
      const prev = parts[i - 1];
      if (p.start < prev.end) return false;
    }
  }

  // Validate sequence: non-empty, all indices in range
  if (!Array.isArray(sequence) || sequence.length === 0) return false;
  for (const idx of sequence) {
    if (idx < 0 || idx >= parts.length) return false;
  }

  // Snapshot for rollback
  const snap = structuredClone(draft);

  // Step 1: cut in time order
  if (!keepPieces(draft, parts, screenWords)) {
    Object.assign(draft, snap);
    return false;
  }

  // Compute lengths of each part
  const lengths = parts.map((p) => p.end - p.start);

  // Track current order of part indices on the timeline
  const currentOrder: number[] = parts.map((_, i) => i);

  // Step 2: move parts to front, going through sequence from LAST to first
  for (let si = sequence.length - 1; si >= 0; si--) {
    const partIdx = sequence[si];

    // Find position of this part in currentOrder
    const pos = currentOrder.indexOf(partIdx);
    if (pos <= 0) continue; // already at front

    // Timeline start = sum of lengths of parts before it in currentOrder
    let timelineStart = 0;
    for (let j = 0; j < pos; j++) {
      timelineStart += lengths[currentOrder[j]];
    }
    const timelineEnd = timelineStart + lengths[partIdx];

    if (!moveRangeToFront(draft, timelineStart, timelineEnd)) {
      Object.assign(draft, snap);
      return false;
    }

    // Update currentOrder: move partIdx to front
    currentOrder.splice(pos, 1);
    currentOrder.unshift(partIdx);
  }

  fitBanner(draft);
  return true;
}
