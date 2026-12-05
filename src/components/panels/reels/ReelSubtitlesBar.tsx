"use client";

import { useEffect, useState } from "react";
import type { VideoProject } from "@/lib/models/project";
import { listReels } from "@/lib/edit/reelMaker";
import { clipsSignature, readMemory, saveChoice, shouldAskUser } from "@/lib/edit/reelSubtitles";
import { saveProject } from "@/lib/storage/db";
import { calmPrimary, calmSecondary } from "@/components/ui/Calm";
import { SwitchRow } from "@/components/phone/dialogParts";

export function ReelSubtitlesBar({ source, version, disabled, onChanged }: { source: VideoProject; version: unknown; disabled?: boolean; onChanged: () => void }) {
  const [reels, setReels] = useState<VideoProject[]>([]);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    listReels(source.id)
      .then((r) => {
        if (alive) setReels(r);
      })
      .catch(() => {
        if (alive) setReels([]);
      });
    return () => {
      alive = false;
    };
  }, [source.id, version]);

  const sig = clipsSignature(source.clips);
  const memory = readMemory(source.id, sig);

  if (!reels.length) return null;

  const busy = applying || !!disabled;
  const allOn = reels.every((r) => r.captions.visible);

  async function apply(add: boolean) {
    setApplying(true);
    setError(false);
    try {
      saveChoice(source.id, sig, add);
      const fresh = await listReels(source.id);
      for (const reel of fresh) {
        if (reel.captions.visible === add) continue;
        const copy = structuredClone(reel);
        copy.captions = { ...copy.captions, visible: add };
        await saveProject(copy);
      }
      const reloaded = await listReels(source.id);
      setReels(reloaded);
      setTick((t) => t + 1);
      onChanged();
    } catch {
      setError(true);
    } finally {
      setApplying(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {shouldAskUser(memory) && (
        <div className="rounded-[12px] border border-white/20 bg-white/[0.04] p-3" data-reel-subs-found>
          <span className="block text-[15px] font-semibold text-white">Your video already has subtitles</span>
          <span className="rf-read-face mt-1 block text-[13px] text-white/60">We didn&apos;t add any, so they don&apos;t show twice.</span>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className={`${calmPrimary} flex-1 min-w-0 focus-visible:ring-2 focus-visible:ring-white/70`}
              data-reel-subs-ok
              disabled={busy}
              onClick={() => apply(false)}
            >
              Sounds good
            </button>
            <button
              type="button"
              className={`${calmSecondary} flex-1 min-w-0 h-[44px] focus-visible:ring-2 focus-visible:ring-white/70`}
              data-reel-subs-add
              disabled={busy}
              onClick={() => apply(true)}
            >
              Add subtitles anyway
            </button>
          </div>
        </div>
      )}
      <div>
        <SwitchRow
          checked={allOn}
          onChange={(v) => apply(v)}
          label="Add subtitles"
          hint="Show captions on every reel."
          data={{ "data-reel-subs-switch": "true" }}
          disabled={busy}
        />
      </div>
      {error && <p className="rf-read-face text-[12px] text-white/50">Couldn&apos;t change the subtitles. Try again.</p>}
    </div>
  );
}
