"use client";

import { useEffect, useRef, useState } from "react";
import type { RunTime } from "@/lib/edit/runTimes";
import { runDetails, runSummary } from "@/lib/edit/runTimes";

export function ReelRunTimes({ runs, projectId }: { runs: RunTime[]; projectId: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const mine = runs.filter((r) => r.projectId === projectId);
  if (mine.length === 0) return null;
  const latest = mine[0];

  async function copy() {
    const text = runs.map((r) => runDetails(r)).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setFailed(false);
      setCopied(true);
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 2000);
    } catch {
      setCopied(false);
      setFailed(true);
    }
  }

  const label = failed ? "Could not copy" : copied ? "Copied" : "Copy";

  return (
    <div className="rounded-[12px] border border-white/20 bg-white/[0.04] p-3" data-reel-times>
      <span className="rf-read-face block text-[13px] text-white/70">Last run: {runSummary(latest)}</span>
      <details className="mt-2">
        <summary className="rf-read-face cursor-pointer text-[13px] text-white/60">Time per step and per reel</summary>
        <pre className="rf-read-face mt-2 max-h-[200px] overflow-auto whitespace-pre-wrap break-words text-[12px] text-white/60">{runDetails(latest)}</pre>
      </details>
      <button
        type="button"
        className="rf-read-face mt-2 h-[32px] rounded-[8px] border border-white/20 bg-white/[0.06] px-3 text-[12px] text-white/70 focus-visible:ring-2 focus-visible:ring-white/70"
        data-reel-times-copy
        onClick={() => copy()}
      >
        {label}
      </button>
    </div>
  );
}
