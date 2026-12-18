import { layoutClips } from "@/lib/models/timeline";
import type { VideoProject, UpperClip, Clip } from "@/lib/models/project";

function clamp(value: number, min: number, max: number): number {
  if (min > max) {
    return min;
  }
  if (value < min) {
    return min;
  }
  if (value > max) {
    return max;
  }
  return value;
}

export function trimUpper(
  uppers: UpperClip[],
  id: string,
  edge: "l" | "r",
  value: number
): UpperClip[] {
  const index = uppers.findIndex((u) => u.clip.id === id);
  if (index === -1) {
    return uppers;
  }

  const target = uppers[index];
  const clip = target.clip;
  const speed = clip.speed || 1;
  const oldIn = clip.inPoint;
  const oldOut = clip.outPoint;
  const start = target.start;

  if (edge === "l") {
    let newIn = clamp(value, 0, oldOut - 0.1);

    // The right end stays put on the timeline, so start moves by (newIn - oldIn) / speed.
    let newStart = start + (newIn - oldIn) / speed;

    // The start must not go below the previous piece's end (the nearest piece ending at or before this one) nor below 0.
    let prevEnd = 0;
    for (let i = 0; i < uppers.length; i++) {
      if (i === index) {
        continue;
      }
      const other = uppers[i];
      const otherClip = other.clip;
      const otherSpeed = otherClip.speed || 1;
      const otherEnd = other.start + (otherClip.outPoint - otherClip.inPoint) / otherSpeed;
      if (other.start <= start && otherEnd > prevEnd) {
        prevEnd = otherEnd;
      }
    }
    const minStart = Math.max(0, prevEnd);
    if (newStart < minStart) {
      // Limit newIn to match so that newStart === minStart.
      newIn = oldIn + (minStart - start) * speed;
      newStart = minStart;
    }

    const newClip: Clip = { ...clip, inPoint: newIn };
    const newUpper: UpperClip = { ...target, clip: newClip, start: newStart };
    const result = uppers.slice();
    result[index] = newUpper;
    return result;
  }

  // edge === "r"
  let newOut = clamp(value, oldIn + 0.1, clip.duration);

  // The end must not pass the next piece's start; if it would, limit newOut.
  let nextStart = Infinity;
  for (let i = 0; i < uppers.length; i++) {
    if (i === index) {
      continue;
    }
    const other = uppers[i];
    if (other.start >= start && other.start < nextStart) {
      nextStart = other.start;
    }
  }
  const maxEnd = nextStart;
  const currentEnd = start + (newOut - oldIn) / speed;
  if (currentEnd > maxEnd) {
    newOut = oldIn + (maxEnd - start) * speed;
  }

  const newClip: Clip = { ...clip, outPoint: newOut };
  const newUpper: UpperClip = { ...target, clip: newClip };
  const result = uppers.slice();
  result[index] = newUpper;
  return result;
}

export function moveUpperToMain(p: VideoProject, id: string): void {
  if (!p.uppers) {
    return;
  }
  const index = p.uppers.findIndex((u) => u.clip.id === id);
  if (index === -1) {
    return;
  }

  const piece = p.uppers[index];
  const clip = piece.clip;

  // Remove that piece from p.uppers.
  p.uppers = p.uppers.filter((_, i) => i !== index);

  // If the piece is muted, set the clip's volume to 0.
  if (piece.muted) {
    clip.volume = 0;
  }

  // Insert its clip into p.clips at the index equal to the number of main clips
  // whose middle on the timeline is before the piece's start.
  const layouts = layoutClips(p.clips);
  let insertIndex = 0;
  for (const layout of layouts) {
    const middle = (layout.start + layout.end) / 2;
    if (middle < piece.start) {
      insertIndex++;
    }
  }

  p.clips = p.clips.slice();
  p.clips.splice(insertIndex, 0, clip);
}

export function pieceAfter(p: VideoProject, clipId: string): UpperClip | null {
  if (!p.uppers || p.clips.length === 0) {
    return null;
  }

  const lastClip = p.clips[p.clips.length - 1];
  if (lastClip.id !== clipId) {
    return null;
  }

  const layouts = layoutClips(p.clips);
  const lastLayout = layouts[layouts.length - 1];
  const clipEnd = lastLayout.end;
  const length = lastLayout.end - lastLayout.start;

  const threshold = clipEnd - Math.min(1, length / 4);

  let bestPiece: UpperClip | null = null;
  for (const piece of p.uppers) {
    if (piece.start >= threshold) {
      if (bestPiece === null || piece.start < bestPiece.start) {
        bestPiece = piece;
      }
    }
  }

  return bestPiece;
}

export function fadeIntoUpper(p: VideoProject, clipId: string, type: "fade" | "fadeblack"): boolean {
  const piece = pieceAfter(p, clipId);
  if (!piece) {
    return false;
  }

  moveUpperToMain(p, piece.clip.id);

  const clip = p.clips.find((c) => c.id === clipId);
  if (clip) {
    clip.transition = { ...clip.transition, type };
  }

  return true;
}
