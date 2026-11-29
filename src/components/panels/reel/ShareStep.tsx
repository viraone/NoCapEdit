"use client";

import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { engine } from "@/lib/playback/engine";
import { useRecap } from "@/lib/recap/recapStore";

const primary = "h-[44px] w-full rounded-[10px] bg-white text-[15px] font-semibold text-black";
const secondary = "flex h-[40px] w-full items-center justify-center rounded-[10px] border border-white/25 px-3 text-[14px] text-white";

export function ShareStep({ onMoments, onStyle }: { onMoments: () => void; onStyle: () => void }) {
  const router = useRouter();
  const making = useRecap((s) => s.making);
  const trailerId = useRecap((s) => s.trailerId);
  const error = useRecap((s) => s.error);
  const make = useRecap((s) => s.make);
  const cancelMake = useRecap((s) => s.cancelMake);

  if (making) {
    return (
      <div data-recap-making className="space-y-2">
        <p className="text-[15px] font-semibold text-white">{making.message}</p>
        <ProgressBar value={making.progress} />
        {making.progress !== null && <p className="text-[13px] text-white/60">{Math.round(making.progress * 100)}%</p>}
        <button type="button" className={secondary} onClick={cancelMake}>Cancel</button>
      </div>
    );
  }

  if (trailerId) {
    return (
      <div className="space-y-3 text-center">
        <div className="flex justify-center">
          <Check size={40} />
        </div>
        <p data-recap-made className="text-[17px] font-semibold text-white">Your reel is ready</p>
        <p className="text-[13px] text-white/60">It is saved in Past reels.</p>
        <button
          type="button"
          className={primary}
          data-reel-save
          onClick={() => {
            engine.pause();
            router.push(`/editor?id=${trailerId}&tool=export`);
          }}
        >
          Save video
        </button>
        <button
          type="button"
          className={secondary}
          data-recap-open
          onClick={() => {
            engine.pause();
            router.push(`/editor?id=${trailerId}&tool=recap`);
          }}
        >
          Watch and fine-tune
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={secondary} data-reel-change-moments onClick={onMoments}>Change moments</button>
          <button type="button" className={secondary} data-reel-change-style onClick={onStyle}>Change style</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className="text-[13px] text-white/60">Nothing made yet.</p>
      <button type="button" className={primary} data-recap-make onClick={() => void make()}>Make my reel</button>
      {error && <p className="rf-read-note rf-error">{error}</p>}
    </div>
  );
}
