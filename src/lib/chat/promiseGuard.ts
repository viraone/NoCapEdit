import type { PlannedChange } from "@/lib/chat/changeTypes";

interface Layout {
  id: string;
  start: number;
  end: number;
}

interface Line {
  start: number;
  end: number;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  const sInt = Math.floor(s);
  const sDec = Math.floor((s - sInt) * 10);
  const sStr = sInt.toString().padStart(2, "0");
  return `${m}:${sStr}.${sDec}`;
}

export function guardPromise(
  changes: PlannedChange[],
  layouts: Layout[],
  line: Line | null
): { changes: PlannedChange[]; refused: string[] } {
  if (line === null) {
    return { changes: [...changes], refused: [] };
  }

  const kept: PlannedChange[] = [];
  const refused: string[] = [];
  const refusalMessage = `That would cut the line your reel is about (said at ${formatTime(line.start)}). Change the promise card first if you want that.`;

  for (const change of changes) {
    let drop = false;

    if (change.type === "remove_piece") {
      const layout = layouts.find((l) => l.id === change.clipId);
      if (layout) {
        // Drop if layout.start - 0.05 <= line.start < layout.end
        if (layout.start - 0.05 <= line.start && line.start < layout.end) {
          drop = true;
        }
        // Drop if overlap > 0.3s
        const overlap = Math.min(layout.end, line.end) - Math.max(layout.start, line.start);
        if (overlap > 0.3) {
          drop = true;
        }
      }
    } else if (change.type === "trim_piece") {
      const layout = layouts.find((l) => l.id === change.clipId);
      if (layout) {
        // change.start is seconds cut off the front
        // change.end is seconds cut off the back
        
        // Front cut part: [layout.start, layout.start + change.start]
        // Back cut part: [layout.end - change.end, layout.end]
        
        const frontCutStart = layout.start;
        const frontCutEnd = layout.start + change.start;
        
        const backCutStart = layout.end - change.end;
        const backCutEnd = layout.end;

        // Check overlap with front cut part > 0.3s
        const frontOverlapStart = Math.max(line.start, frontCutStart);
        const frontOverlapEnd = Math.min(line.end, frontCutEnd);
        const frontOverlap = Math.max(0, frontOverlapEnd - frontOverlapStart);
        
        if (frontOverlap > 0.3) {
          drop = true;
        }

        // Check overlap with back cut part > 0.3s
        if (!drop) {
          const backOverlapStart = Math.max(line.start, backCutStart);
          const backOverlapEnd = Math.min(line.end, backCutEnd);
          const backOverlap = Math.max(0, backOverlapEnd - backOverlapStart);
          
          if (backOverlap > 0.3) {
            drop = true;
          }
        }
      }
    }

    if (drop) {
      refused.push(refusalMessage);
    } else {
      kept.push(change);
    }
  }

  return { changes: kept, refused };
}
