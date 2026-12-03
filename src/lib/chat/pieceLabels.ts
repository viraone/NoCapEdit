import type { VideoProject } from "@/lib/models/project";
import type { TimelinePiece } from "@/lib/chat/timelineModel";

interface NameTag {
  text: string;
  start: number;
  end: number;
}

function isNameTag(o: { kind: string; variant?: string; background?: string | null; color?: string; y?: number }): boolean {
  if (o.kind !== "text") return false;
  if (o.variant !== "title") return false;
  if (o.background !== "#ffffff") return false;
  if (o.color !== "#000000") return false;
  if (typeof o.y !== "number" || Math.abs(o.y - 0.62) > 0.01) return false;
  return true;
}

function collectNameTags(project: VideoProject): NameTag[] {
  const out: NameTag[] = [];
  for (const o of project.overlays) {
    if (o.kind !== "text") continue;
    if (!isNameTag(o)) continue;
    const collapsed = o.text.replace(/\s+/g, " ").trim();
    if (!collapsed) continue;
    out.push({ text: collapsed, start: o.start, end: o.end });
  }
  return out;
}

export function pieceLabel(project: VideoProject, piece: TimelinePiece, pieces: TimelinePiece[]): string {
  const tags = collectNameTags(project);
  const pieceLen = piece.end - piece.start;
  let best: NameTag | null = null;
  let bestOverlap = 0;
  if (pieceLen > 0) {
    for (const tag of tags) {
      const overlap = Math.min(piece.end, tag.end) - Math.max(piece.start, tag.start);
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        best = tag;
      }
    }
  }
  if (best && bestOverlap >= pieceLen / 2) {
    return best.text;
  }

  const photoMatch = /^photo-\d+(\.\w+)?$/i.exec(piece.name);
  if (photoMatch) {
    if (piece.number === 1) return "Opening photo";
    const last = pieces.length > 0 ? pieces[pieces.length - 1] : piece;
    if (piece === last || (pieces.length > 0 && piece.number === pieces[pieces.length - 1].number)) {
      return "Closing photo";
    }
    return "Photo";
  }

  const momentMatch = /^moment-(\d+)(\.\w+)?$/i.exec(piece.name);
  if (momentMatch) {
    return `Moment ${momentMatch[1]}`;
  }

  return piece.name;
}

export function stepTime(pieces: TimelinePiece[], t: number, direction: -1 | 1): number {
  if (!pieces.length) return t;

  if (direction === 1) {
    for (const p of pieces) {
      if (p.start > t + 0.05) return p.start;
    }
    return t;
  }

  // direction === -1
  let current: TimelinePiece | null = null;
  let currentIndex = -1;
  for (let i = 0; i < pieces.length; i++) {
    if (pieces[i].start <= t) {
      current = pieces[i];
      currentIndex = i;
    } else {
      break;
    }
  }

  if (!current) {
    return pieces[0].start;
  }

  const intoPiece = t - current.start;
  if (intoPiece > 1) {
    return current.start;
  }

  if (currentIndex > 0) {
    return pieces[currentIndex - 1].start;
  }

  return pieces[0].start;
}
