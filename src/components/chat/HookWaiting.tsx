"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, Check, Loader2, Minus, RefreshCw, X } from "lucide-react";
import type { HookVerdict } from "@/lib/coach/hookVerdict";
import { hookSummary } from "@/lib/coach/hookSummary";
import { midSentence, unfinishedSummary, waitClock } from "@/lib/coach/hookWaiting";

export function HookWaiting({
  stage,
  ai,
  startedAt,
  verdict,
  pending,
  watchStep,
}: {
  stage: "measuring" | "asking";
  ai: string;
  startedAt: number;
  verdict: HookVerdict | null;
  pending: string[];
  watchStep?: string | null;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const clock = waitClock(now - startedAt);
  const line2 = watchStep
    ? `${watchStep} · ${clock}`
    : stage === "asking"
      ? `${ai} is looking at the opening · ${clock}`
      : `Measuring the opening on this computer · ${clock}`;

  return (
    <div
      data-hook-waiting
      className="rounded-xl border-2 border-coach-blue bg-[#121a2b] p-4"
    >
      <div className="flex items-center gap-3">
        <Loader2 size={48} className="shrink-0 animate-spin text-coach-blue" />
        <div>
          <div role="status" className="text-[21px] text-white">
            Still checking your hook
          </div>
          <div className="text-[15px] text-[#8fb8ff]">{line2}</div>
        </div>
      </div>

      {stage === "asking" && verdict !== null && (
        <div>
          {verdict.bad.map((line, i) => (
            <div
              key={`bad-${i}`}
              className="flex items-center gap-2.5 border-t border-coach-line py-2 text-[14px]"
            >
              <X size={16} className="shrink-0 text-coach-bad" />
              <span className="text-white">{line}</span>
            </div>
          ))}
          {verdict.good.map((line, i) => (
            <div
              key={`good-${i}`}
              className="flex items-center gap-2.5 border-t border-coach-line py-2 text-[14px]"
            >
              <Check size={16} className="shrink-0 text-coach-good" />
              <span className="text-white">{line}</span>
            </div>
          ))}
          {pending.map((name) => (
            <div
              key={`pending-${name}`}
              className="flex items-center gap-2.5 border-t border-coach-line py-2 text-[14px] text-[#8fb8ff]"
            >
              <Loader2 size={16} className="shrink-0 animate-spin" />
              <span>{name}: waiting for {midSentence(ai)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function HookUnfinished({
  title,
  verdict,
  pending,
  onAgain,
  extra,
}: {
  title: string;
  verdict: HookVerdict;
  pending: string[];
  onAgain: () => void;
  extra?: ReactNode;
}) {
  const { passed, total } = hookSummary(verdict);

  return (
    <div
      data-hook-hero
      data-hook-unfinished
      className="rounded-xl border-2 border-coach-warn bg-[#211b0e] p-4"
    >
      <div className="flex gap-3">
        <AlertTriangle size={28} className="shrink-0 text-coach-warn" />
        <div className="flex-1">
          <div data-hook-note className="text-[19px] text-coach-warn">
            {title}
          </div>
          <div className="text-[14px] text-coach-mute">
            {unfinishedSummary(passed, total, pending.length)}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2 self-start">
          {extra}
          <button
            type="button"
            data-hook-again
            onMouseDown={(e) => e.preventDefault()}
            onClick={onAgain}
            className="flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-coach-edge bg-coach-raise px-2.5 py-1.5 text-[13px] text-white"
          >
            <RefreshCw size={12} />
            Try again
          </button>
        </div>
      </div>

      <div>
        {verdict.bad.map((line, i) => (
          <div
            key={`bad-${i}`}
            className="flex items-center gap-2.5 border-t border-coach-line py-2 text-[14px]"
          >
            <X size={16} className="shrink-0 text-coach-bad" />
            <span className="text-white">{line}</span>
          </div>
        ))}
        {verdict.good.map((line, i) => (
          <div
            key={`good-${i}`}
            className="flex items-center gap-2.5 border-t border-coach-line py-2 text-[14px]"
          >
            <Check size={16} className="shrink-0 text-coach-good" />
            <span className="text-white">{line}</span>
          </div>
        ))}
        {pending.map((name) => (
          <div
            key={`pending-${name}`}
            className="flex items-center gap-2.5 border-t border-coach-line py-2 text-[14px] text-coach-warn"
          >
            <Minus size={16} className="shrink-0" />
            <span>{name}: not checked</span>
          </div>
        ))}
      </div>
    </div>
  );
}
