export type BarBlock = { kind: "clip" | "new"; label: string; fraction: number };

export function barBlocks(
  pieces: { start: number; end: number }[],
  at: number,
  seconds: number
): BarBlock[] {
  const reelEnd = pieces.length > 0 ? pieces[pieces.length - 1].end : 0;
  const total = reelEnd + seconds;
  if (total <= 0) return [];

  let insertAfter = -1;
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    if (p.end <= at + 0.1) {
      insertAfter = i;
    } else if (p.start < at - 0.1 && p.end > at + 0.1) {
      insertAfter = i;
      break;
    }
  }

  const blocks: BarBlock[] = [];
  for (let i = 0; i < pieces.length; i++) {
    blocks.push({
      kind: "clip",
      label: String(i + 1),
      fraction: (pieces[i].end - pieces[i].start) / total,
    });
    if (i === insertAfter) {
      blocks.push({ kind: "new", label: "new", fraction: seconds / total });
    }
  }
  if (insertAfter === -1) {
    blocks.unshift({ kind: "new", label: "new", fraction: seconds / total });
  }

  return blocks;
}
