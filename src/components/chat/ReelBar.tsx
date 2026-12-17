"use client";
import { barBlocks } from "@/lib/coach/reelBar";

function mmss(t: number): string {
  const total = Math.floor(t);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function ReelBar(props: {
  pieces: { start: number; end: number }[];
  at: number;
  seconds: number;
}) {
  const blocks = barBlocks(props.pieces, props.at, props.seconds);
  if (blocks.length === 0) return null;

  const reelEnd = props.pieces.length > 0 ? props.pieces[props.pieces.length - 1].end : 0;
  const total = reelEnd + props.seconds;

  return (
    <div data-testid="coach-reel-bar">
      <div className="flex h-5 gap-px overflow-hidden rounded">
        {blocks.map((b, i) => (
          <div
            key={i}
            className={`flex items-center justify-center text-[10px] ${
              b.kind === "clip" ? "bg-sys-gray3 text-label-2" : "bg-sys-blue text-white font-medium"
            }`}
            style={{ width: `${b.fraction * 100}%`, minWidth: 14 }}
          >
            {b.label}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-label-3">
        <span>0:00</span>
        <span>{mmss(total)}</span>
      </div>
    </div>
  );
}
