"use client";

import { useEffect, useState } from "react";
import { useCover } from "@/lib/coach/coverStore";
import { coverChecks, coverSummary } from "@/lib/coach/coverChecks";
import { measureCover, type CoverMeasure } from "@/lib/coach/coverMeasure";

const SPOTS = ["top", "middle", "low"] as const;

function nextSpot(spot: string): string {
  const idx = SPOTS.indexOf(spot as (typeof SPOTS)[number]);
  const next = SPOTS[(idx + 1) % SPOTS.length];
  return next === "top" ? "high" : next;
}

export function CoverReport() {
  const stills = useCover((s) => s.stills);
  const pick = useCover((s) => s.pick);
  const title = useCover((s) => s.title);
  const spot = useCover((s) => s.spot);
  const style = useCover((s) => s.style);
  const font = useCover((s) => s.font);
  const pos = useCover((s) => s.pos);
  const size = useCover((s) => s.size);

  const [measure, setMeasure] = useState<CoverMeasure | null>(null);

  const still = stills[pick];

  useEffect(() => {
    if (!still?.jpeg) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void measureCover(still.jpeg, title, spot, style, font, pos, size).then((result) => {
        if (!cancelled) setMeasure(result);
      });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [still?.jpeg, title, spot, style, font, pos, size]);

  if (!still) return null;

  const checks = measure
    ? coverChecks({ title, rect: measure.rect, contrast: measure.contrast, face: measure.face })
    : [];
  const summary = coverSummary(checks);

  const firstMoveId = checks.find(
    (c) => (c.id === "safe" || c.id === "face") && c.status === "bad",
  )?.id;

  return (
    <div data-cover-report className="rounded-xl border border-coach-line bg-coach-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-[15px] font-medium text-white">Cover report</span>
        <span data-cover-summary className="text-[14px] text-coach-mute">
          {!measure
            ? "Measuring…"
            : summary.total === 0
              ? "Type some words to check the cover"
              : `${summary.passed} of ${summary.total} checks pass`}
        </span>
      </div>

      {summary.total > 0 && (
        <div className="mt-3 space-y-3">
          {checks.map((check) => {
            const good = check.status === "good";
            const bad = check.status === "bad";
            return (
              <div key={check.id} data-cover-check={check.id}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        "h-3 w-3 shrink-0 rounded-full " +
                        (good ? "bg-sys-green" : bad ? "bg-sys-red" : "bg-white/30")
                      }
                    />
                    <span className="text-[15px] text-white">{check.title}</span>
                  </div>
                  <span
                    className={
                      "text-[13px] " +
                      (good ? "text-sys-green" : bad ? "text-sys-red" : "text-coach-mute")
                    }
                  >
                    {good ? "Good" : bad ? "To fix" : "Not measured"}
                  </span>
                </div>
                <div className="mt-1 text-[14px] text-coach-mute">{check.measured}</div>
                {bad && <div className="text-[13px] text-coach-mute">Target: {check.target}</div>}
                {bad && (check.id === "safe" || check.id === "face") && firstMoveId === check.id && (
                  <button
                    type="button"
                    data-cover-move
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => useCover.getState().setSpot(nextSpot(spot) === "high" ? "top" : (nextSpot(spot) as "middle" | "low"))}
                    className="mt-2 w-full rounded-xl bg-sys-blue px-4 py-3 text-[15px] font-medium text-white hover:bg-sys-blue/90"
                  >
                    Try the {nextSpot(spot)} spot
                  </button>
                )}
                {bad && check.id === "words" && (
                  <p className="mt-1 text-[13px] text-white">
                    Shorten it to 1 to 3 words. The suggestions below can help.
                  </p>
                )}
                {bad && check.id === "readable" && (
                  <p className="mt-1 text-[13px] text-white">
                    Try a Box or Outline style, or move the words.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {summary.total > 0 && (
        <p className="mt-3 text-[13px] text-coach-mute">
          The safe area is the box inside the TikTok buttons and caption. Face and readability are
          measured on this picture.
        </p>
      )}
    </div>
  );
}
