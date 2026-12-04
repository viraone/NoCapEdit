"use client";

import { showClock, type ReelSort } from "@/lib/reels/tileData";

interface ReelTilesToolbarProps {
  summary: {
    count: number;
    totalLength: number;
    averageScore: number | null;
    withResults: number;
  };
  sort: ReelSort;
  onSort: (s: ReelSort) => void;
  onlyWithoutResults: boolean;
  onOnlyWithoutResults: (v: boolean) => void;
}

export function ReelTilesToolbar({
  summary,
  sort,
  onSort,
  onlyWithoutResults,
  onOnlyWithoutResults,
}: ReelTilesToolbarProps) {
  const parts: string[] = [];
  parts.push(`${summary.count} ${summary.count === 1 ? "reel" : "reels"}`);
  parts.push(`${showClock(summary.totalLength)} of clips`);
  if (summary.averageScore !== null) {
    parts.push(`average score ${summary.averageScore}`);
  }
  parts.push(`${summary.withResults} with results`);

  const sortOptions: { value: ReelSort; label: string }[] = [
    { value: "score", label: "Top score" },
    { value: "show", label: "Show order" },
    { value: "length", label: "Length" },
  ];

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-2 shrink-0">
      <span className="text-[12px] text-white/55">{parts.join(" · ")}</span>
      <div className="flex items-center gap-1.5">
        {sortOptions.map((opt) => {
          const active = sort === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              data-reel-sort={opt.value}
              aria-pressed={active}
              onClick={() => onSort(opt.value)}
              className={`rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
                active
                  ? "bg-white text-black"
                  : "border border-white/15 text-white/70 hover:bg-white/10"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
        <button
          type="button"
          data-reel-filter
          aria-pressed={onlyWithoutResults}
          onClick={() => onOnlyWithoutResults(!onlyWithoutResults)}
          className={`ml-2 rounded-full px-3 py-1 text-[12px] font-medium transition-colors ${
            onlyWithoutResults
              ? "bg-white text-black"
              : "border border-white/15 text-white/70 hover:bg-white/10"
          }`}
        >
          No results saved
        </button>
      </div>
    </div>
  );
}
