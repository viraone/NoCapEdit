"use client";

import type { FracBox } from "@/lib/watermark/applyMark";
import { zoomView } from "@/lib/watermark/dragBox";
import { calmPrimary, calmSecondary } from "@/components/ui/Calm";

export function MarkResult({
  before,
  after,
  box,
  frameAspect,
  found,
  onRestore,
  onKeep,
}: {
  before: string;
  after: string | null;
  box: FracBox;
  frameAspect: number;
  found: boolean;
  onRestore: () => void;
  onKeep: () => void;
}) {
  const view = zoomView(box, frameAspect);

  const pictureStyle = (picture: string) => ({
    backgroundImage: `url(${picture})`,
    backgroundSize: view.backgroundSize,
    backgroundPosition: view.backgroundPosition,
    aspectRatio: String(view.aspect),
  });

  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-[13px]">Before</p>
        <div
          className="w-full rounded-[10px] bg-no-repeat"
          style={pictureStyle(before)}
        />
      </div>
      <div>
        <p className="mb-1 text-[13px]">After</p>
        {after === null ? (
          <p className="text-[13px]">
            The new picture could not be loaded; the preview shows the cleaned video.
          </p>
        ) : (
          <div
            data-mark-after
            className="w-full rounded-[10px] bg-no-repeat"
            style={pictureStyle(after)}
          />
        )}
      </div>
      {!found && (
        <p className="rounded-lg border border-sys-yellow/40 bg-sys-yellow/10 px-2 py-1.5 text-[13px]">
          I could not make out the letters, so the whole box was filled. If it looks soft, put it back and draw a tighter box.
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className={`${calmSecondary} flex-1`} onClick={onRestore}>
          Put it back
        </button>
        <button type="button" className={`${calmPrimary} flex-1`} onClick={onKeep}>
          Keep it
        </button>
      </div>
    </div>
  );
}
