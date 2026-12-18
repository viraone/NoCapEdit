"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { hookCheckDetails, type CheckStatus } from "@/lib/coach/hookDetail";
import { CHECK_EVIDENCE, KIND_LABEL } from "@/lib/coach/hookEvidence";
import { TONE_CLASS } from "@/components/chat/HookHero";
import { HookFixAction } from "@/components/chat/HookFixAction";
import { SpotButton } from "@/components/chat/SpotButton";
import { useEditor } from "@/store/editorStore";
import { isTikTok } from "@/lib/coach/audience";

const STATUS_WORD: Record<CheckStatus, string> = {
  good: "Pass",
  bad: "To fix",
  middle: "So-so",
  unchecked: "Not checked",
};

const STATUS_TONE: Record<CheckStatus, string> = {
  good: "good",
  bad: "bad",
  middle: "none",
  unchecked: "none",
};

const DOT_CLASS: Record<CheckStatus, string> = {
  good: "bg-coach-good",
  bad: "bg-coach-bad",
  middle: "bg-coach-mute",
  unchecked: "bg-coach-mute",
};

export function HookChecks({ measures }: { measures: HookMeasures }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [passOpen, setPassOpen] = useState(false);
  const details = hookCheckDetails(measures);
  const project = useEditor((s) => s.project);
  const tiktok = isTikTok(project);

  const goodDetails = details.filter((d) => d.status === "good");
  const otherDetails = details.filter((d) => d.status !== "good");

  const renderRow = (detail: (typeof details)[number]) => {
    const isOpen = openId === detail.id;
    const evidence = CHECK_EVIDENCE[detail.id];
    const tone = STATUS_TONE[detail.status];
    const toneClass = TONE_CLASS[tone] || "text-coach-mute";
    const dotClass = DOT_CLASS[detail.status];
    const first = detail.badge === "Do this first";

    return (
      <div
        key={detail.id}
        data-hook-check={detail.id}
        className="rounded-xl bg-coach-raise px-4 py-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className={`h-3 w-3 rounded-full ${dotClass}`} />
            <span className="text-[15px] text-white">{detail.title}</span>
          </div>
          <span
            className={
              first
                ? "rounded-full bg-[#3a1d22] text-[#ff8f8f] px-2.5 py-0.5 text-[13px]"
                : `text-[13px] ${toneClass}`
            }
          >
            {detail.badge ?? STATUS_WORD[detail.status]}
          </span>
        </div>

        {!first && (
          <>
            <div className="mt-1.5 text-[14px] text-coach-mute">
              Measured: {detail.measured}
            </div>
            <div className="text-[14px] text-coach-mute">
              Target: {detail.target}
            </div>
            {detail.note && (
              <div className="mt-1 text-[14px] text-coach-mute">
                {detail.note}
              </div>
            )}
          </>
        )}
        {detail.status === "bad" && (
          <div className="mt-2">
            <HookFixAction id={detail.id} measures={measures} />
          </div>
        )}
        {detail.status === "bad" && detail.find && detail.find.length > 0 && <SpotButton find={detail.find} />}

        {!tiktok && (
          <>
            <button
              type="button"
              data-hook-why={detail.id}
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : detail.id)}
              className="mt-1.5 text-[13px] text-[#8fb8ff]"
            >
              {isOpen ? "Hide" : "Why?"}
            </button>

            {isOpen && (
              <div className="mt-2 space-y-1.5">
                {evidence.map((point, i) => (
                  <div key={i} className="text-[13px]">
                    <span className="mr-1.5 inline-block rounded bg-[#1c2c4d] px-1.5 py-0.5 text-[13px] text-[#8fb8ff]">
                      {KIND_LABEL[point.kind]}
                    </span>
                    <span className="text-white">{point.text}</span>
                    <div className="mt-0.5 text-[13px] text-coach-mute">
                      Source: {point.source}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="rounded-xl border border-coach-line bg-coach-card p-4">
      <div className="text-[17px] text-white">Why each check</div>
      <div className="mt-3 space-y-4">
        {otherDetails.map(renderRow)}
      </div>
      {goodDetails.length > 0 && (
        <div className="mt-3">
          <button
            type="button"
            data-hook-pass-fold
            onClick={() => setPassOpen((v) => !v)}
            className="flex w-full items-center justify-between rounded-[10px] bg-coach-raise px-3 py-3"
          >
            <span className="text-[15px] text-white">
              {goodDetails.length === 1
                ? "1 check passes"
                : `${goodDetails.length} checks pass`}
            </span>
            {passOpen ? (
              <ChevronUp className="h-4 w-4 text-coach-mute" />
            ) : (
              <ChevronDown className="h-4 w-4 text-coach-mute" />
            )}
          </button>
          {passOpen && (
            <div className="mt-3 space-y-4">
              {goodDetails.map(renderRow)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
