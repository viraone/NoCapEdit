import type { Span } from "./editPiece";
import { partsOf } from "./spanParts";

export type ReelSection = Span & { words: string };
export type ReelExtra = Span & { key: string; after: number; words: string };
export type ReelItem = Span & { key: string; name: string; added: boolean; words: string };

function overlapLen(a: Span, b: Span): number {
  const s = Math.max(a.start, b.start);
  const e = Math.min(a.end, b.end);
  return Math.max(0, e - s);
}

export function reelItems(
  sections: ReelSection[],
  names: string[],
  order: number[],
  extras: ReelExtra[],
  saved: string[] | null
): ReelItem[] {
  const sectionItems: ReelItem[] = sections.map((s, i) => ({
    start: s.start,
    end: s.end,
    cuts: s.cuts,
    key: `s${i}`,
    name: names[i],
    added: false,
    words: s.words,
  }));

  const extraItems: ReelItem[] = [];
  for (const extra of extras) {
    const len = extra.end - extra.start;
    let overlaps = 0;
    for (const s of sections) {
      overlaps += overlapLen(extra, s);
    }
    if (overlaps >= len / 2) continue;
    extraItems.push({
      start: extra.start,
      end: extra.end,
      cuts: extra.cuts,
      key: `a${extra.key}`,
      name: `${names[extra.after]}, added`,
      added: true,
      words: extra.words,
    });
  }

  const defaultList: ReelItem[] = [];
  for (const i of order) {
    if (i < 0 || i >= sectionItems.length) continue;
    defaultList.push(sectionItems[i]);
    for (const extra of extras) {
      if (extra.after !== i) continue;
      const len = extra.end - extra.start;
      let overlaps = 0;
      for (const s of sections) {
        overlaps += overlapLen(extra, s);
      }
      if (overlaps >= len / 2) continue;
      defaultList.push({
        start: extra.start,
        end: extra.end,
        cuts: extra.cuts,
        key: `a${extra.key}`,
        name: `${names[extra.after]}, added`,
        added: true,
        words: extra.words,
      });
    }
  }

  if (saved === null) return defaultList;

  const byKey = new Map<string, ReelItem>();
  for (const item of defaultList) {
    byKey.set(item.key, item);
  }

  const result: ReelItem[] = [];
  const used = new Set<string>();

  for (const key of saved) {
    const item = byKey.get(key);
    if (!item) continue;
    if (used.has(key)) continue;
    result.push(item);
    used.add(key);
  }

  for (const item of defaultList) {
    if (used.has(item.key)) continue;
    const idx = defaultList.indexOf(item);
    let prevKey: string | null = null;
    for (let j = idx - 1; j >= 0; j--) {
      if (used.has(defaultList[j].key)) {
        prevKey = defaultList[j].key;
        break;
      }
    }
    if (prevKey === null) {
      result.unshift(item);
    } else {
      const pos = result.findIndex(r => r.key === prevKey);
      result.splice(pos + 1, 0, item);
    }
    used.add(item.key);
  }

  return result;
}

export function moveKey(keys: string[], from: number, to: number): string[] {
  const result = [...keys];
  const clampedTo = Math.max(0, Math.min(to, result.length - 1));
  const [moved] = result.splice(from, 1);
  result.splice(clampedTo, 0, moved);
  return result;
}

export function reelSeconds(items: ReelItem[]): number {
  let sum = 0;
  for (const item of items) {
    for (const p of partsOf(item)) {
      sum += p.end - p.start;
    }
  }
  return sum;
}

export function reelPlan(items: ReelItem[]): { parts: { start: number; end: number }[]; sequence: number[] } {
  const ranges: { start: number; end: number; itemPos: number }[] = [];
  for (let i = 0; i < items.length; i++) {
    for (const p of partsOf(items[i])) {
      ranges.push({ start: p.start, end: p.end, itemPos: i });
    }
  }

  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  const parts: { start: number; end: number }[] = [];
  const partItemPos: number[] = [];
  let prevEnd = -Infinity;

  for (const r of sorted) {
    let s = r.start;
    if (s < prevEnd) s = prevEnd;
    if (r.end - s < 0.3) continue;
    parts.push({ start: s, end: r.end });
    partItemPos.push(r.itemPos);
    prevEnd = r.end;
  }

  const indexed = parts.map((p, idx) => ({ p, idx, itemPos: partItemPos[idx] }));
  indexed.sort((a, b) => {
    if (a.itemPos !== b.itemPos) return a.itemPos - b.itemPos;
    return a.p.start - b.p.start;
  });

  const sequence = indexed.map(x => x.idx);

  return { parts, sequence };
}
