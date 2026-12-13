import type { Span } from "./editPiece";

const MIN_PART = 0.05;
const MIN_REMAIN = 0.3;

function clipCut(cut: { start: number; end: number }, spanStart: number, spanEnd: number): { start: number; end: number } | null {
  const s = Math.max(cut.start, spanStart);
  const e = Math.min(cut.end, spanEnd);
  if (e - s < MIN_PART) return null;
  return { start: s, end: e };
}

function mergeCuts(cuts: { start: number; end: number }[]): { start: number; end: number }[] {
  if (cuts.length === 0) return [];
  const sorted = [...cuts].sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [{ ...sorted[0] }];
  for (let i = 1; i < sorted.length; i++) {
    const last = merged[merged.length - 1];
    const cur = sorted[i];
    if (cur.start <= last.end + MIN_PART) {
      last.end = Math.max(last.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }
  return merged;
}

export function partsOf(span: Span): { start: number; end: number }[] {
  const cuts = span.cuts ? mergeCuts(span.cuts.map(c => clipCut(c, span.start, span.end)!).filter(Boolean)) : [];
  if (cuts.length === 0) return [{ start: span.start, end: span.end }];

  const parts: { start: number; end: number }[] = [];
  let pos = span.start;
  for (const cut of cuts) {
    if (cut.start > pos + MIN_PART) {
      parts.push({ start: pos, end: cut.start });
    }
    pos = Math.max(pos, cut.end);
  }
  if (span.end > pos + MIN_PART) {
    parts.push({ start: pos, end: span.end });
  }
  return parts;
}

export function lengthOf(span: Span): number {
  return partsOf(span).reduce((sum, p) => sum + (p.end - p.start), 0);
}

export function addCut(span: Span, cut: { start: number; end: number }): Span {
  const clipped = clipCut(cut, span.start, span.end);
  if (!clipped) return span;

  const newCuts = span.cuts ? [...span.cuts] : [];
  newCuts.push(clipped);
  const merged = mergeCuts(newCuts);

  // Check if cut reaches start (within 0.05)
  if (merged.length > 0 && merged[0].start <= span.start + MIN_PART) {
    const firstCut = merged[0];
    const newStart = firstCut.end;
    const remainingCuts = merged.slice(1);
    const newSpan: Span = { start: newStart, end: span.end };
    if (remainingCuts.length > 0) {
      newSpan.cuts = remainingCuts;
    }
    if (lengthOf(newSpan) < MIN_REMAIN) return span;
    return newSpan;
  }

  // Check if cut reaches end (within 0.05)
  if (merged.length > 0 && merged[merged.length - 1].end >= span.end - MIN_PART) {
    const lastCut = merged[merged.length - 1];
    const newEnd = lastCut.start;
    const remainingCuts = merged.slice(0, -1);
    const newSpan: Span = { start: span.start, end: newEnd };
    if (remainingCuts.length > 0) {
      newSpan.cuts = remainingCuts;
    }
    if (lengthOf(newSpan) < MIN_REMAIN) return span;
    return newSpan;
  }

  // Cut is in the middle
  const newSpan: Span = { start: span.start, end: span.end };
  if (merged.length > 0) {
    newSpan.cuts = merged;
  }
  if (lengthOf(newSpan) < MIN_REMAIN) return span;
  return newSpan;
}

export function removeCutAt(span: Span, t: number): Span {
  if (!span.cuts || span.cuts.length === 0) return span;

  const idx = span.cuts.findIndex(c => t >= c.start && t <= c.end);
  if (idx === -1) return span;

  const newCuts = span.cuts.filter((_, i) => i !== idx);
  const result: Span = { start: span.start, end: span.end };
  if (newCuts.length > 0) {
    result.cuts = newCuts;
  }
  return result;
}

export function splitParts(span: Span, marks: number[]): { start: number; end: number }[] {
  const parts = partsOf(span);
  const result: { start: number; end: number }[] = [];

  for (const part of parts) {
    const innerMarks = marks
      .filter(m => m > part.start + MIN_PART && m < part.end - MIN_PART)
      .sort((a, b) => a - b);

    if (innerMarks.length === 0) {
      result.push(part);
    } else {
      let pos = part.start;
      for (const m of innerMarks) {
        if (m - pos > MIN_PART) {
          result.push({ start: pos, end: m });
        }
        pos = m;
      }
      if (part.end - pos > MIN_PART) {
        result.push({ start: pos, end: part.end });
      }
    }
  }

  return result;
}

export function dragEdge(span: Span, edge: "start" | "end", t: number, lo: number, hi: number): Span {
  let newStart = span.start;
  let newEnd = span.end;

  if (edge === "start") {
    newStart = Math.max(lo, Math.min(t, span.end - MIN_REMAIN));
  } else {
    newEnd = Math.min(hi, Math.max(t, span.start + MIN_REMAIN));
  }

  const newSpan: Span = { start: newStart, end: newEnd };
  if (span.cuts && span.cuts.length > 0) {
    const clipped = span.cuts
      .map(c => clipCut(c, newStart, newEnd))
      .filter((c): c is { start: number; end: number } => c !== null);
    if (clipped.length > 0) {
      newSpan.cuts = clipped;
    }
  }
  return newSpan;
}

export function zoomView(base: { start: number; end: number }, center: number, width: number): { start: number; end: number } {
  const baseLen = base.end - base.start;
  if (width >= baseLen) return { start: base.start, end: base.end };

  let start = center - width / 2;
  let end = center + width / 2;

  if (start < base.start) {
    start = base.start;
    end = start + width;
  }
  if (end > base.end) {
    end = base.end;
    start = end - width;
  }

  return { start, end };
}
