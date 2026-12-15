import type { VideoProject } from "@/lib/models/project";
import { keepRange } from "@/lib/coach/keepRange";
import { cutRange } from "@/lib/coach/edits";
import { putBanner } from "@/lib/coach/banner";
import { fitBanner } from "@/lib/coach/bannerFit";

export function keepPieces(draft: VideoProject, pieces: { start: number; end: number }[], screenWords?: string): boolean {
  if (!pieces || pieces.length === 0) return false;

  // Validate pieces
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    if (p.end <= p.start) return false;
    if (i > 0) {
      const prev = pieces[i - 1];
      if (p.start < prev.end) return false;
    }
  }

  const first = pieces[0];
  const last = pieces[pieces.length - 1];

  let changed = keepRange(draft, first.start, last.end);

  if (pieces.length > 1) {
    // Cut gaps from last to first
    // Gap i is between pieces[i-1].end and pieces[i].start
    // Times are relative to first.start because keepRange shifted everything left by first.start
    for (let i = pieces.length - 1; i >= 1; i--) {
      const prevEnd = pieces[i - 1].end;
      const currStart = pieces[i].start;
      
      const gapStart = prevEnd - first.start;
      const gapEnd = currStart - first.start;
      
      if (gapEnd - gapStart >= 0.05) {
        if (cutRange(draft, gapStart, gapEnd)) {
          changed = true;
        }
      }
    }
  }

  if (screenWords && screenWords.trim() !== "") {
    const newDuration = last.end - first.start;
    putBanner(draft, screenWords, false, newDuration);
    fitBanner(draft);
    changed = true;
  }

  return changed;
}
