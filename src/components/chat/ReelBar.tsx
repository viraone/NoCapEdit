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

  const newIdx = blocks.findIndex((b) => b.kind === "new");
  const beforeFraction =
    newIdx >= 0 ? blocks.slice(0, newIdx).reduce((sum, b) => sum + b.fraction, 0) : 0;
  const leftPct = beforeFraction * 100;
  const anchorRight = beforeFraction > 0.7;

  return (
    <div data-testid="coach-reel-bar">
      <div className="relative">
        <div className="flex text-[10px]">
          <span className="text-label-2">Your reel with the new clip in</span>
        </div>
        <span
          className="absolute top-0 text-[10px] text-sys-blue"
          style={anchorRight ? { right: 0 } : { left: `${leftPct}%` }}
        >
          +{Math.round(props.seconds)} s at {mmss(props.at)}
        </span>
      </div>
      <div className="flex h-7 gap-0.5 overflow-hidden rounded-md">
        {blocks.map((b, i) => (
          <div
            key={i}
            className={`flex items-center justify-center ${
              b.kind === "clip"
                ? "bg-sys-gray3 text-label-2 text-[11px]"
                : "bg-sys-blue text-white text-[11px] font-semibold ring-1 ring-sys-blue/60 shadow"
            }`}
            title={b.kind === "clip" ? `Clip ${b.label}` : undefined}
            style={{ width: `${b.fraction * 100}%`, minWidth: 18 }}
          >
            {b.kind === "clip" ? b.label : "new"}
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-label-3">
        <span>0:00</span>
        {props.pieces.length > 0 && <span>was {mmss(reelEnd)}</span>}
        <span className="text-label-1 font-medium">{mmss(total)}</span>
      </div>
    </div>
  );
}
