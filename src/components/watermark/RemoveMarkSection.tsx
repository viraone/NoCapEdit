"use client";

import { useState } from "react";
import type { Clip } from "@/lib/models/project";
import { useEditor } from "@/store/editorStore";
import { restoreClipMark } from "@/lib/watermark/applyMark";
import { RemoveMarkDialog } from "@/components/watermark/RemoveMarkDialog";
import { CalmGroup, calmSecondary } from "@/components/ui/Calm";

export function RemoveMarkSection({ clip }: { clip: Clip }) {
  const onMainTrack = useEditor((s) => s.project?.clips.some((c) => c.id === clip.id) ?? false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inDesktop = typeof window !== "undefined" && !!window.nocapDesktop?.ffmpeg;
  if (!inDesktop || !onMainTrack || clip.still) {
    return null;
  }

  async function onRestore() {
    setError(null);
    try {
      await restoreClipMark(clip.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <CalmGroup title="Watermark">
      {clip.markFix ? (
        <div className="space-y-2">
          <p data-mark-removed className="text-[13px] text-sys-green">
            Watermark removed from this clip.
          </p>
          <button type="button" className={`${calmSecondary} w-full`} onClick={onRestore}>
            Put the original back
          </button>
          {error ? (
            <p role="alert" className="text-[13px] text-sys-red">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
      <button
        type="button"
        data-mark-open
        className={`${calmSecondary} w-full`}
        onClick={() => setOpen(true)}
      >
        {clip.markFix ? "Remove another…" : "Remove watermark…"}
      </button>
      {!clip.markFix ? (
        <p className="rf-read-note">
          For a logo or web address that stays in one place for the whole clip.
        </p>
      ) : null}
      {open ? <RemoveMarkDialog clip={clip} onClose={() => setOpen(false)} /> : null}
    </CalmGroup>
  );
}
