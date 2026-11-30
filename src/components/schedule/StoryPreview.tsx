"use client";

import { previewSpots } from "@/lib/schedule/storyPreview";

export function StoryPreview({
  thumb,
  name,
  linkUrl,
  linkLabel,
  linkAt,
  overlay,
  overlayAt,
}: {
  thumb: string;
  name: string;
  linkUrl: string;
  linkLabel: string;
  linkAt: "top" | "middle" | "bottom";
  overlay: string;
  overlayAt: "top" | "middle" | "bottom";
}) {
  const spots = previewSpots({ linkUrl, linkLabel, linkAt, overlay, overlayAt });
  const hasContent = spots.length > 0;

  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.035] p-3">
      <p className="text-[13px] font-semibold text-white">Preview</p>
      <div className="mt-2 flex justify-center">
        <div
          data-story-preview
          role="img"
          aria-label={`Preview of ${name}`}
          className="relative overflow-hidden rounded-xl bg-black"
          style={{
            width: 200,
            aspectRatio: "9 / 16",
            backgroundImage: thumb ? `url(${thumb})` : undefined,
            backgroundSize: "contain",
            backgroundPosition: "center",
            backgroundRepeat: "no-repeat",
          }}
        >
          {spots.map((spot, i) => (
            <div
              key={i}
              className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{ top: `${spot.y * 100}%`, maxWidth: "85%" }}
            >
              {spot.kind === "link" ? (
                <span
                  data-preview-link
                  className="inline-block rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-blue-600"
                >
                  {spot.text}
                </span>
              ) : (
                <span
                  data-preview-text
                  className="block text-center text-[13px] font-bold text-white"
                  style={{ textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}
                >
                  {spot.text}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      {!hasContent && (
        <p className="mt-2 text-center text-[11px] text-white/40">
          No link sticker or text yet.
        </p>
      )}
      <p className="mt-2 text-center text-[11px] text-white/40">
        An estimate: Instagram draws its own stickers, so size and place can differ a little. Rehearse is the real
        check.
      </p>
    </div>
  );
}
