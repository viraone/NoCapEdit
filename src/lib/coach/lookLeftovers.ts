"use client";
import { grabSourceFrame } from "@/lib/media/grabSourceFrame";
import type { Leftover } from "@/lib/coach/leftovers";

export type LookedShot = Leftover & { kind: string; what: string };

type ShotLookBridge = {
  nocapDesktop?: {
    caption?: {
      shotLook?: (jpeg: string) => Promise<{ ok: boolean; reply?: { kind: string; what: string } }>;
    };
  };
};

export async function lookLeftovers(
  assetId: string,
  url: string,
  shots: Leftover[],
  onProgress: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<LookedShot[] | null> {
  const bridge = (window as unknown as ShotLookBridge);
  const shotLook = bridge.nocapDesktop?.caption?.shotLook;
  if (!shotLook) return null;

  let selected = shots;
  if (shots.length > 30) {
    const silent = shots.filter(s => !s.text);
    const spoken = shots.filter(s => s.text);
    const remainingSlots = 30 - silent.length;
    if (remainingSlots > 0) {
      const step = Math.max(1, Math.floor(spoken.length / remainingSlots));
      const spreadSpoken = spoken.filter((_, i) => i % step === 0);
      selected = [...silent, ...spreadSpoken].sort((a, b) => a.start - b.start);
    } else {
      selected = silent;
    }
  }

  const total = selected.length;
  const results: LookedShot[] = [];
  let failures = 0;
  let hasSuccess = false;

  let cache: Record<string, Record<string, { kind: string; what: string }>> = {};
  try {
    const raw = localStorage.getItem("nocap.shotLook");
    if (raw) cache = JSON.parse(raw);
  } catch { /* ignore */ }

  for (let i = 0; i < total; i++) {
    if (signal?.aborted) return null;
    const shot = selected[i];
    const t = (shot.start + shot.end) / 2;
    const cacheKey = shot.start.toFixed(1);
    const cached = cache[assetId]?.[cacheKey];

    let kind = "other";
    let what = "";

    if (cached) {
      kind = cached.kind;
      what = cached.what;
      hasSuccess = true;
    } else {
      const jpeg = await grabSourceFrame(url, t, 512);
      let r: { ok: boolean; reply?: { kind: string; what: string } } | null = null;
      if (jpeg) {
        try {
          r = await shotLook(jpeg);
        } catch {
          r = null;
        }
      }

      if (r && r.ok && r.reply) {
        kind = r.reply.kind;
        what = r.reply.what;
        hasSuccess = true;
        if (!cache[assetId]) cache[assetId] = {};
        cache[assetId][cacheKey] = { kind, what };
        try {
          localStorage.setItem("nocap.shotLook", JSON.stringify(cache));
        } catch { /* ignore */ }
      } else {
        failures++;
        if (failures >= 3 && !hasSuccess) return null;
      }
    }

    results.push({ ...shot, kind, what });
    onProgress(i + 1, total);
  }

  return results;
}
