"use client";

import { useMemo } from "react";
import { useTape } from "@/lib/multiclip/tapeStore";
import { buildShotList, summarizeShotList } from "@/lib/multiclip/shotList";
import { tapeSupport } from "@/lib/multiclip/makeTape";
import { formatClock, formatSize, describeShots, describeSound } from "@/lib/multiclip/tapeText";
import type { SoundReport, LineUp } from "@/lib/multiclip/types";
import type { PictureResult } from "@/lib/multiclip/readPicture";
import type { PickedClip } from "@/lib/multiclip/store";

export function TapeCard(props: {
  report: SoundReport;
  lineUp: LineUp;
  pictures: PictureResult[];
  clips: PickedClip[];
  names: Record<string, string>;
}) {
  const { report, lineUp, pictures, clips, names } = props;
  const { phase, progress, result, error, start, stop, save } = useTape();

  const plan = useMemo(() => {
    const durations: Record<string, number> = {};
    for (const clip of clips) {
      if (typeof clip.duration === "number") durations[clip.id] = clip.duration;
    }
    const list = buildShotList({ report, pictures, lineUp, durations });
    return { list, summary: summarizeShotList(list) };
  }, [report, pictures, lineUp, clips]);

  const support = tapeSupport();

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-4 text-zinc-100">
      <h3 className="text-sm font-semibold">Your whole-set tape</h3>

      {phase !== "done" && (
        <>
          <p className="mt-2 text-sm text-zinc-300">
            The whole set, {formatClock(plan.list.end - plan.list.start)}. Nothing is cut.
          </p>
          <p className="mt-1 text-sm text-zinc-300">{describeShots(plan.summary)}.</p>
          <p className="mt-1 text-sm text-zinc-300">
            {describeSound(plan.list.words, plan.list.laughs, plan.list.mixLaughs, names)}
          </p>
          {plan.summary.uncoveredSeconds > 0 && (
            <p className="mt-1 text-xs text-zinc-500">
              {Math.round(plan.summary.uncoveredSeconds)} seconds have no picture from any camera; the tape holds the last picture there.
            </p>
          )}
        </>
      )}

      {!support.ok ? (
        <p className="mt-2 text-sm text-amber-400">{support.reason}</p>
      ) : phase === "idle" || phase === "error" ? (
        <>
          <button
            onClick={start}
            className="mt-3 rounded bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-500 disabled:opacity-50"
          >
            Make the whole-set tape
          </button>
          {phase === "error" && error && (
            <p className="mt-2 text-sm text-amber-400">{error}</p>
          )}
          <p className="mt-2 text-xs text-zinc-500">
            Made on this computer; your videos are not sent anywhere. A long set can take a few minutes. Keep this tab open until it is done.
          </p>
        </>
      ) : phase === "making" ? (
        <>
          <div className="mt-3 h-2 w-full overflow-hidden rounded bg-zinc-800">
            <div
              className="h-2 bg-blue-600"
              style={{
                width:
                  Math.min(
                    100,
                    Math.round(((progress?.seconds ?? 0) / (progress?.total || 1)) * 100)
                  ) + "%",
              }}
            />
          </div>
          <p className="mt-2 text-sm text-zinc-300">
            {!progress
              ? "Starting..."
              : progress.stage === "sound"
                ? "Getting the sound ready..."
                : progress.stage === "video"
                  ? `Putting the tape together: ${formatClock(progress.seconds)} of ${formatClock(progress.total)}`
                  : "Checking the tape..."}
          </p>
          <button
            onClick={stop}
            className="mt-3 rounded border border-zinc-600 px-3 py-1 text-sm text-zinc-200 hover:bg-zinc-800"
          >
            Stop
          </button>
        </>
      ) : phase === "done" && result ? (
        <>
          <p className="mt-2 text-sm text-zinc-300">
            Your tape is ready: {formatClock(result.seconds)}, {formatSize(result.size)}.
          </p>
          <button
            onClick={save}
            className="mt-3 rounded bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-500 disabled:opacity-50"
          >
            Download the tape
          </button>
          <button
            onClick={start}
            className="mt-3 rounded border border-zinc-600 px-3 py-1 text-sm text-zinc-200 hover:bg-zinc-800"
          >
            Make it again
          </button>
          {result.warnings.map((w, i) => (
            <p key={i} className="mt-2 text-sm text-amber-400">
              {w}
            </p>
          ))}
          <p className="mt-2 text-xs text-zinc-500">
            The tape stays in this tab until you close the page or change your recordings.
          </p>
        </>
      ) : null}
    </div>
  );
}
