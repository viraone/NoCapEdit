"use client";
import type { ReactNode } from "react";
import type { Addition } from "@/lib/coach/suggestItems";
import type { AddPlan } from "@/lib/coach/addPlan";
import type { AddLabel } from "@/lib/coach/addLabel";
import { ClipPicture } from "@/components/chat/ClipPicture";
import { ReelBar } from "@/components/chat/ReelBar";

function mmss(sec: number): string {
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function AdditionCard(props: {
  index: number;
  item: Addition;
  entry: { plan: Extract<AddPlan, { ok: true }>; label: AddLabel; pieces: { start: number; end: number }[] } | null;
  inReel: boolean;
  url?: string;
  children?: ReactNode;
}) {
  const { index, item, entry, inReel, url, children } = props;

  const times = url
    ? [
        Math.max(item.start, item.start + 0.3),
        (item.start + item.end) / 2,
        Math.min(item.end, item.end - 0.4),
      ]
    : [];

  const resultText = entry?.label.result ?? "";
  const prefix = "Your reel goes ";
  const reelBecomes = resultText.startsWith(prefix) ? resultText.slice(prefix.length) : resultText;

  return (
    <div data-testid="coach-suggest-item" className="mt-3 rounded-xl border border-sys-gray4 bg-sys-gray5 p-3">
      <div className="flex items-start gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sys-blue text-[12px] font-bold text-white">
          {index + 1}
        </span>
        <span className="text-[14px] font-bold text-label-1 flex-1">{item.title}</span>
        <div className="flex items-center gap-1">
          <span className="rounded-full bg-sys-gray4 px-2 py-0.5 text-[10px] text-label-2">
            +{Math.round(item.end - item.start)} s
          </span>
          <span className="rounded-full bg-sys-gray4 px-2 py-0.5 text-[10px] text-label-2">
            {item.text ? "Spoken" : "Silent"}
          </span>
          {inReel && (
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-400">
              ✓ In your reel
            </span>
          )}
        </div>
      </div>

      <p className="mt-1 text-label-2">{item.why}</p>

      {url && (
        <div className="mt-2">
          <p className="text-[10px] uppercase tracking-wide text-label-3">Frames of the clip</p>
          <div className="mt-1 flex gap-1.5">
            {times.map((t, i) => (
              <div key={i}>
                <ClipPicture url={url} time={t} />
                <p className="text-[10px] text-label-3">{mmss(t)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-2 border-l-2 border-sys-blue pl-2">
        <p className="text-[10px] text-label-3">What is said</p>
        <p className="text-label-1">{item.text ? `“${item.text}”` : "No words, picture only."}</p>
      </div>

      {entry && !inReel && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-md bg-sys-gray4 px-2 py-1.5">
              <p className="text-[10px] uppercase text-label-3">Adds</p>
              <p className="text-[13px] font-semibold text-label-1">about {Math.round(entry.plan.end - entry.plan.start)} s</p>
            </div>
            <div className="rounded-md bg-sys-gray4 px-2 py-1.5">
              <p className="text-[10px] uppercase text-label-3">Goes in at</p>
              <p className="text-[13px] font-semibold text-label-1">{mmss(entry.plan.at)} of your reel</p>
            </div>
            <div className="rounded-md bg-sys-gray4 px-2 py-1.5">
              <p className="text-[10px] uppercase text-label-3">Reel becomes</p>
              <p className="text-[13px] font-semibold text-label-1">{reelBecomes}</p>
            </div>
            <div className="rounded-md bg-sys-gray4 px-2 py-1.5">
              <p className="text-[10px] uppercase text-label-3">From your full video</p>
              <p className="text-[13px] font-semibold text-label-1">{mmss(entry.plan.start)} to {mmss(entry.plan.end)}</p>
            </div>
          </div>

          <div className="mt-3">
            <p className="text-[10px] uppercase text-label-3">Where it goes</p>
            <p className="text-label-2">{entry.label.goes}</p>
            <ReelBar pieces={entry.pieces} at={entry.plan.at} seconds={entry.plan.end - entry.plan.start} />
          </div>
        </>
      )}

      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}
