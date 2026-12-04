"use client";

import { useEffect, useState } from "react";
import type { VideoProject } from "@/lib/models/project";
import { posterPlan } from "@/lib/reels/posterPlan";
import { getAsset } from "@/lib/storage/db";
import { captureFrame } from "@/lib/media/thumbnails";
import { computePlacement } from "@/lib/models/placement";

const cache = new Map<string, { key: string; url: string }>();

export function useReelPosters(reels: VideoProject[]): Record<string, string> {
  const [posters, setPosters] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      for (const reel of reels) {
        if (cancelled) return;

        try {
          const plan = posterPlan(reel);
          if (!plan) continue;

          const cached = cache.get(reel.id);
          if (cached && cached.key === plan.key) {
            setPosters((prev) => ({ ...prev, [reel.id]: cached.url }));
            continue;
          }

          const asset = await getAsset(plan.assetId);
          if (!asset) continue;

          if (cached) {
            cache.delete(reel.id);
            URL.revokeObjectURL(cached.url);
            setPosters((prev) => {
              const next = { ...prev };
              delete next[reel.id];
              return next;
            });
          }

          const picture = await captureFrame(asset.blob, plan.time, 1600);
          const bitmap = await createImageBitmap(picture);

          const canvas = document.createElement("canvas");
          canvas.width = plan.frame.width;
          canvas.height = plan.frame.height;
          const ctx = canvas.getContext("2d")!;
          
          ctx.fillStyle = "black";
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          const placement = computePlacement(
            { width: bitmap.width, height: bitmap.height },
            { zoom: plan.zoom, pan: plan.pan },
            plan.frame,
          );

          ctx.drawImage(bitmap, placement.dx, placement.dy, placement.dw, placement.dh);
          bitmap.close();

          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob((b) => resolve(b), "image/jpeg", 0.85),
          );
          
          if (!blob) continue;

          const url = URL.createObjectURL(blob);
          
          cache.set(reel.id, { key: plan.key, url });
          
          if (!cancelled) {
            setPosters((prev) => ({ ...prev, [reel.id]: url }));
          }
        } catch {
          // Ignore errors for this reel
        }
      }
    };

    run();

    return () => {
      cancelled = true;
    };
  }, [reels]);

  return posters;
}
