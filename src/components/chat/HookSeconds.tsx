"use client";
import { useState } from "react";
import { useEditor } from "@/store/editorStore";
import type { Still } from "@/lib/coach/grabFrames";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { openingTrack, laterLine } from "@/lib/coach/hookSummary";
import { splitMarksByStrip } from "@/lib/coach/hookMeasures";

type Props = {
  stills: Still[];
  measures: HookMeasures;
};

export function HookSeconds({ stills, measures }: Props) {
  const [selected, setSelected] = useState<number | null>(null);

  const lastStillAt = stills.length > 0 ? stills[stills.length - 1].time : 0;
  const track = openingTrack(measures, lastStillAt);
  const { span, stillTo, marks } = track;
  const { onStrip, later } = splitMarksByStrip(marks, span);

  const toneBg: Record<string, string> = {
    good: "bg-coach-good",
    bad: "bg-coach-bad",
    warn: "bg-coach-warn",
    none: "bg-coach-mute",
  };

  const toneText: Record<string, string> = {
    good: "text-coach-good",
    bad: "text-coach-bad",
    warn: "text-coach-warn",
    none: "text-coach-mute",
  };

  return (
    <div className="rounded-xl border border-coach-line bg-coach-card p-3">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-white">Your first seconds</span>
        <span className="text-[11px] text-coach-mute">Tap a picture to jump there</span>
      </div>

      <div
        className="mt-2 grid gap-1"
        style={{ gridTemplateColumns: `repeat(${stills.length}, minmax(0, 1fr))` }}
      >
        {stills.map((s) => {
          const isSelected = selected === s.time;
          return (
            <button
              key={s.time}
              type="button"
              data-hook-still
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setSelected(s.time);
                useEditor.getState().seek(s.time);
              }}
              className={
                "rounded-md " +
                (isSelected ? "outline outline-2 outline-coach-blue" : "")
              }
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={s.jpeg}
                alt=""
                className="h-auto w-full rounded-md object-cover"
              />
              <p className="mt-0.5 text-[11px] text-coach-mute">{s.time.toFixed(1)} s</p>
            </button>
          );
        })}
      </div>

      <div
        className="relative mt-2"
        data-hook-track
        style={{ height: 20 + 14 * (onStrip.length + (stillTo > 0 ? 1 : 0)) }}
      >
        {/* Bar */}
        <div
          className="absolute left-0 right-0 h-[8px] rounded bg-coach-raise"
          style={{ top: 4 }}
        />

        {/* Still portion */}
        {stillTo > 0 && (
          <>
            <div
              className="absolute left-0 h-[8px] rounded bg-coach-bad"
              style={{ top: 4, width: `${(stillTo / span) * 100}%` }}
            />
            <span
              className="absolute text-[11px] text-coach-bad"
              style={{ left: 0, top: 18 + onStrip.length * 14 }}
            >
              Still picture, {measures.stillSeconds.toFixed(1)} s
            </span>
          </>
        )}

        {/* Marks */}
        {onStrip.map((mark, i) => {
          const pct = (mark.at / span) * 100;
          const labelStyle: React.CSSProperties =
            pct <= 60
              ? { left: `${pct}%`, paddingLeft: 5 }
              : { right: `${100 - pct}%`, paddingRight: 5 };

          const labelTop = 18 + i * 14;
          const lineHeight = 32 + i * 14;

          return (
            <div key={mark.id}>
              {/* Line */}
              <div
                className={"absolute w-[2px] " + toneBg[mark.tone]}
                style={{ top: 0, height: lineHeight, left: `${pct}%` }}
              />
              {/* Label */}
              <span
                className={"absolute text-[11px] whitespace-nowrap " + toneText[mark.tone]}
                style={{ ...labelStyle, top: labelTop }}
              >
                {mark.text}
              </span>
            </div>
          );
        })}
      </div>
      {later.map((mark) => (
        <p key={mark.id} className="mt-1 text-[11px] text-coach-mute" data-hook-later>
          {laterLine(mark.id, mark.at)}
        </p>
      ))}
    </div>
  );
}
