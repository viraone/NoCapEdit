"use client";

import { useState } from "react";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { hookCheckDetails, type CheckStatus } from "@/lib/coach/hookDetail";
import { CHECK_EVIDENCE, KIND_LABEL } from "@/lib/coach/hookEvidence";
import { TONE_CLASS } from "@/components/chat/HookHero";
import { HookFixAction } from "@/components/chat/HookFixAction";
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
  const details = hookCheckDetails(measures);
  const project = useEditor((s) => s.project);
  const tiktok = isTikTok(project);

  return (
    <div className="rounded-xl border border-coach-line bg-coach-card p-3">
      <div className="text-[16px] text-white">Why each check</div>
      <div className="mt-2 space-y-3">
        {details.map((detail) => {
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
              className="rounded-[10px] bg-coach-raise px-3 py-2.5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className={`h-2.5 w-2.5 rounded-full ${dotClass}`} />
                  <span className="text-[14px] text-white">{detail.title}</span>
                </div>
                <span
                  className={
                    first
                      ? "rounded-full bg-[#3a1d22] text-[#ff8f8f] px-2.5 py-0.5 text-[11px]"
                      : `text-[13px] ${toneClass}`
                  }
                >
                  {detail.badge ?? STATUS_WORD[detail.status]}
                </span>
              </div>

              {!first && (
                <>
                  <div className="mt-1.5 text-[13px] text-coach-mute">
                    Measured: {detail.measured}
                  </div>
                  <div className="text-[13px] text-coach-mute">
                    Target: {detail.target}
                  </div>
                  {detail.note && (
                    <div className="mt-1 text-[13px] text-coach-mute">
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
                          <span className="mr-1.5 inline-block rounded bg-[#1c2c4d] px-1.5 py-0.5 text-[12px] text-[#8fb8ff]">
                            {KIND_LABEL[point.kind]}
                          </span>
                          <span className="text-white">{point.text}</span>
                          <div className="mt-0.5 text-[12px] text-coach-mute">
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
        })}
      </div>
    </div>
  );
}
