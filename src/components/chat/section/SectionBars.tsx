"use client";

import { lengthOf } from "@/lib/coach/spanParts";
import type { Span } from "@/lib/coach/editPiece";

const COLORS = ["#8fb8ff", "#5fe0a8", "#c99bff", "#ffc14d"];

export function SectionTabs({
  pieces,
  spans,
  index,
  onSelect,
  names,
}: {
  pieces: { label?: string }[];
  spans: Span[];
  index: number;
  onSelect: (i: number) => void;
  names?: string[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {spans.map((span, i) => {
        const len = Math.round(lengthOf(span));
        const label = names?.[i] ?? pieces[i]?.label;
        const selected = i === index;
        return (
          <button
            key={i}
            type="button"
            data-testid="section-tab"
            onClick={() => onSelect(i)}
            className={`rounded-md px-2.5 py-1.5 text-[13px] ${
              selected ? "bg-sys-blue text-white" : "bg-sys-gray4 text-white hover:bg-sys-gray4/80"
            }`}
            style={{ borderBottom: `3px solid ${COLORS[i % COLORS.length]}` }}
          >
            {i + 1}
            {label ? ` ${label}` : ""} · {len} s
          </button>
        );
      })}
    </div>
  );
}

export function TotalBar({
  spans,
  index,
  min,
  max,
}: {
  spans: Span[];
  index: number;
  min: number;
  max: number;
}) {
  const total = spans.reduce((sum, s) => sum + lengthOf(s), 0);
  const shown = Math.round(total);
  const over = shown > max;
  const under = shown < min;
  const color = over || under ? "text-sys-orange" : "text-label-2";
  const text = over
    ? `Total ${shown} s · over ${max} s`
    : under
      ? `Total ${shown} s · under ${min} s`
      : `Total ${shown} s`;
  const full = Math.max(max * 1.25, total);

  return (
    <div>
      <div className={`flex justify-between text-[13px] ${color}`}>
        <span data-testid="section-total">{text}</span>
        <span className="text-label-3">goal {min} to {max} s</span>
      </div>
      <div className="relative mt-1 h-2 w-full overflow-hidden rounded bg-sys-gray4">
        {spans.map((s, i) => (
          <div
            key={i}
            className="absolute inset-y-0"
            style={{
              left: `${(spans.slice(0, i).reduce((sum, p) => sum + lengthOf(p), 0) / full) * 100}%`,
              width: `${(lengthOf(s) / full) * 100}%`,
              backgroundColor: COLORS[i % COLORS.length],
              opacity: i === index ? 1 : 0.45,
            }}
          />
        ))}
        <div className="absolute inset-y-0 w-[1px] bg-white" style={{ left: `${(min / full) * 100}%` }} />
        <div className="absolute inset-y-0 w-[1px] bg-white" style={{ left: `${(max / full) * 100}%` }} />
      </div>
    </div>
  );
}
