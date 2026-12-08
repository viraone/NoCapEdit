"use client";

import type { SoundReport } from "@/lib/multiclip/types";
import { badge, clock, voiceText, laughText, volumeText } from "@/lib/multiclip/words";

interface Props {
  report: SoundReport;
  index: number;
  name: string;
  playing: boolean;
  onPlay: () => void;
}

export function RecordingRow({ report, index, name, playing, onPlay }: Props) {
  const r = report.recordings[index];
  const best = Math.max(...report.recordings.map((rec) => rec.laughDb));
  const b = badge(report, index);
  const isWords = index === report.words;
  const isLaughs = index === report.laughs && !isWords;
  const barColor = isWords ? "fill-amber-400" : isLaughs ? "fill-green-400" : "fill-gray-500";
  const longest = report.longest;

  let from = 0;
  let to = 0;
  if (longest) {
    from = Math.max(longest.start - 4, report.start);
    to = Math.min(longest.end + 6, report.end);
  }

  return (
    <div className="rounded-lg border border-gray-700 bg-gray-800 p-4">
      <div className="mb-2 flex items-center gap-2">
        <span className="font-medium text-gray-100">{name}</span>
        <span
          className={`rounded px-2 py-0.5 text-xs ${
            b === "SKIP" ? "bg-gray-600 text-gray-300" : "bg-blue-600 text-white"
          }`}
        >
          {b}
        </span>
      </div>
      <svg viewBox="0 0 640 40" preserveAspectRatio="none" className="h-10 w-full">
        {longest && (
          <rect
            x={(longest.start - from) / (to - from) * 640}
            y={0}
            width={(longest.end - longest.start) / (to - from) * 640}
            height={40}
            fill="rgba(255,105,180,0.15)"
          />
        )}
        {r.strip.map((value, i) => {
          const h = Math.min(40, Math.max(1, 40 * Math.pow(10, value / 20)));
          const y = (40 - h) / 2;
          return <rect key={i} x={i * 4} y={y} width={2.5} height={h} className={barColor} />;
        })}
      </svg>
      <div className="mt-2 space-y-1 text-sm text-gray-300">
        <div>{voiceText(r)}</div>
        <div>{laughText(r, best)}</div>
        <div>{volumeText(r)}</div>
      </div>
      {longest && (
        <button
          onClick={onPlay}
          className="mt-3 rounded bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-500"
        >
          {playing ? "Stop" : `Play the ${clock(longest.start - report.start)} laugh`}
        </button>
      )}
    </div>
  );
}
