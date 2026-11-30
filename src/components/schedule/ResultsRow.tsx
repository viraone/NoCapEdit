"use client";

import { useEffect, useRef, useState } from "react";
import type { ScheduleBridge, StoryResults } from "@/lib/schedule/scheduleBridge";
import { resultsLine, stillCounting } from "@/lib/schedule/results";

export function ResultsRow({
  api,
  id,
  results,
}: {
  api: Pick<ScheduleBridge, "results">;
  id: string;
  results: StoryResults | null;
}) {
  const [reading, setReading] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const read = async () => {
    setReading(true);
    setWhy(null);
    try {
      const res = await api.results(id);
      if (!alive.current) return;
      if (!res.ok) setWhy(res.why);
    } catch {
      if (alive.current) setWhy("The app did not answer.");
    } finally {
      if (alive.current) setReading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-results-read
          onClick={read}
          disabled={reading}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white hover:bg-white/10 disabled:opacity-50"
        >
          {results ? "Read again" : "Get results"}
        </button>
      </div>
      {reading && (
        <p className="mt-1 text-[11px] text-white/40">Reading from Instagram… about two minutes. Leave the phone alone.</p>
      )}
      {why && (
        <p data-results-why className="mt-1 text-[11px] text-white/40">
          {why}
        </p>
      )}
      {results && (
        <>
          <p data-results-line className="mt-1 text-[13px] font-semibold text-white">
            {resultsLine(results)}
          </p>
          <p className="mt-1 text-[11px] text-white/40">
            Read {new Date(results.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            {stillCounting(results) ? " · the Story was still up, so these can still rise" : ""}
          </p>
        </>
      )}
    </div>
  );
}
