"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { problemCount, problemReport, readProblems, subscribeProblems } from "@/lib/errors/problemLog";

export default function ProblemLogButton({ className }: { className?: string }) {
  const count = useSyncExternalStore(subscribeProblems, problemCount, () => 0);
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [report, setReport] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  if (count === 0) return null;

  async function copy() {
    const about = `${location.host} | ${navigator.userAgent}`;
    const text = problemReport(readProblems(), about);
    try {
      await navigator.clipboard.writeText(text);
      setFailed(false);
      setCopied(true);
      if (timerRef.current !== null) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 4000);
    } catch {
      setCopied(false);
      setReport(text);
      setFailed(true);
    }
  }

  const label = copied ? "Copied. Paste it into a message." : "Copy error log";

  return (
    <div className={className}>
      <button
        type="button"
        className="rf-read-face h-[32px] rounded-[8px] border border-white/20 bg-white/[0.06] px-3 text-[12px] text-white/70 focus-visible:ring-2 focus-visible:ring-white/70"
        data-problem-log
        onClick={() => copy()}
      >
        {label}
      </button>
      {failed ? (
        <textarea
          data-problem-log-text
          readOnly
          value={report}
          onFocus={(e) => e.currentTarget.select()}
          className="rf-read-face mt-2 block h-[120px] w-full rounded-[8px] border border-white/20 bg-white/[0.04] p-2 text-[12px] text-white/70"
        />
      ) : null}
      <p className="rf-read-face mt-2 text-[12px] text-white/60">
        It holds what went wrong and your browser&apos;s name. Never your key or your video.
      </p>
    </div>
  );
}
