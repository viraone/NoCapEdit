"use client";

import { RefreshCw } from "lucide-react";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import type { HookVerdict } from "@/lib/coach/hookVerdict";
import { hookSummary, lineTone } from "@/lib/coach/hookSummary";

type Level = HookVerdict["level"];

export const LEVEL_STYLES: Record<Level, { border: string; bg: string; accent: string }> = {
  weak: { border: "border-[#5a2a31]", bg: "bg-[#1e1417]", accent: "#ff6b6b" },
  okay: { border: "border-[#5a4a22]", bg: "bg-[#1d1912]", accent: "#ffc14d" },
  strong: { border: "border-[#1f5a41]", bg: "bg-[#121d18]", accent: "#5fe0a8" },
};

export const TONE_CLASS: Record<string, string> = {
  good: "text-coach-good",
  bad: "text-coach-bad",
  warn: "text-coach-warn",
  none: "text-white",
};

export function HookHero({
  verdict,
  onAgain,
  by,
}: {
  verdict: HookVerdict;
  onAgain: () => void;
  by?: string;
}) {
  const { passed, total, title, headline, rest, good } = hookSummary(verdict);
  const style = LEVEL_STYLES[verdict.level];

  const r = 37;
  const stroke = 10;
  const size = 88;
  const center = size / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = total > 0 ? passed / total : 0;
  const dash = circumference * fraction;

  return (
    <div
      data-hook-hero
      className={`flex gap-3.5 rounded-xl border p-4 ${style.border} ${style.bg}`}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        aria-label={`${passed} of ${total} checks pass`}
        className="shrink-0"
      >
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={style.accent}
          strokeOpacity={0.15}
          strokeWidth={stroke}
        />
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={style.accent}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          transform={`rotate(-90 ${center} ${center})`}
        />
        <text
          x={center}
          y={center}
          textAnchor="middle"
          dominantBaseline="central"
          fill="#ffffff"
          className="text-[22px] font-medium"
          fontSize={22}
        >
          {passed}/{total}
        </text>
      </svg>

      <div className="flex-1">
        <div className="text-[22px] font-medium" style={{ color: style.accent }}>
          {title}
        </div>
        <div className="text-[14px] text-coach-mute">
          {by ? `${passed} of ${total} checks pass · checked by ${by}` : `${passed} of ${total} checks pass`}
        </div>
        <div className="text-[20px] text-white">{headline}</div>
        {rest.map((line, i) => (
          <div key={`rest-${i}`} className="text-[14px] leading-relaxed text-coach-mute">
            {line}
          </div>
        ))}
        {good.length > 0 && (
          <details>
            <summary className="cursor-pointer text-[14px] text-coach-good py-1">
              {good.length === 1 ? "1 check passes" : `${good.length} checks pass`}
            </summary>
            {good.map((line, i) => (
              <div key={`good-${i}`} className="text-[14px] leading-relaxed text-coach-good">
                {line}
              </div>
            ))}
          </details>
        )}
      </div>

      <div className="self-start">
        <button
          type="button"
          data-hook-again
          onMouseDown={(e) => e.preventDefault()}
          onClick={onAgain}
          className="flex items-center gap-1.5 rounded-lg border border-coach-edge bg-coach-raise px-4 py-2.5 text-[14px] text-white"
        >
          <RefreshCw size={12} />
          Measure again
        </button>
      </div>
    </div>
  );
}

export function HookNumbers({
  lines,
  measures,
  toFix,
}: {
  lines: { label: string; value: string }[];
  measures: HookMeasures;
  toFix: number;
}) {
  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}
    >
      {lines.map((line) => {
        const tone = lineTone(line.label, measures);
        return (
          <div
            key={line.label}
            data-hook-line={line.label}
            className="rounded-[10px] bg-coach-raise px-3 py-2.5"
          >
            <div className="text-[13px] text-coach-mute">{line.label}</div>
            <div className={`text-[18px] ${TONE_CLASS[tone]}`}>{line.value}</div>
          </div>
        );
      })}
      <div className="rounded-[10px] bg-[#1e1417] px-3 py-2.5">
        <div className="text-[13px] text-coach-mute">To fix</div>
        <div className="text-[18px] text-white">{toFix}</div>
      </div>
    </div>
  );
}
