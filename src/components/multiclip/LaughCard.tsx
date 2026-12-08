"use client";

import { clock } from "@/lib/multiclip/words";
import type { SoundReport } from "@/lib/multiclip/types";

export function LaughCard({ report }: { report: SoundReport }) {
  const moments = report.moments;
  const span = report.end - report.start;
  const perMin = span > 0 ? (moments.length / span) * 60 : 0;
  const longest = report.longest;
  const longestSec = longest ? longest.end - longest.start : 0;
  const best = report.best;
  const quietest = report.quietest;

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
      <h3 className="mb-3 text-sm font-semibold text-zinc-200">Laughs</h3>
      {moments.length === 0 ? (
        <p className="text-sm text-zinc-400">No laughs were found.</p>
      ) : (
        <>
          <svg viewBox="0 0 1000 40" preserveAspectRatio="none" className="h-14 w-full">
            {moments.map((m, i) => {
              const x = span > 0 ? ((m.start - report.start) / span) * 1000 : 0;
              const w = Math.max(3, span > 0 ? ((m.end - m.start) / span) * 1000 : 3);
              const h = Math.min(38, 8 + 3 * (m.end - m.start));
              return <rect key={i} x={x} y={40 - h} width={w} height={h} fill="#ec4899" />;
            })}
          </svg>
          <div className="mt-1 flex justify-between text-xs text-zinc-500">
            <span>0:00</span>
            <span>{clock(span)}</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-zinc-800 p-3">
              <div className="text-lg font-semibold">{moments.length}</div>
              <div className="text-xs text-zinc-400">laughs and applause breaks</div>
            </div>
            <div className="rounded-lg bg-zinc-800 p-3">
              <div className="text-lg font-semibold">{perMin.toFixed(1)}</div>
              <div className="text-xs text-zinc-400">per minute</div>
            </div>
            <div className="rounded-lg bg-zinc-800 p-3">
              <div className="text-lg font-semibold">{Math.round(longestSec)} s</div>
              <div className="text-xs text-zinc-400">
                longest, at {longest ? clock(longest.start - report.start) : "0:00"}
              </div>
            </div>
          </div>
          {best && quietest && (
            <p className="mt-3 text-sm text-zinc-300">
              Your strongest 5 minutes start at {clock(best.start - report.start)} ({Math.round(best.seconds)} s of laughing). The quietest start at {clock(quietest.start - report.start)} ({Math.round(quietest.seconds)} s).
            </p>
          )}
        </>
      )}
      <p className="mt-3 text-xs text-zinc-500">Found automatically, so treat the counts as close, not exact.</p>
    </div>
  );
}
