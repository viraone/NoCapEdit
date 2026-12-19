"use client";

import type { VideoProject } from "@/lib/models/project";
import { changesIn } from "@/lib/coach/flashTrim";
import { fitShots } from "@/lib/coach/fitShots";
import type { AddSegment } from "@/lib/coach/insertPiece";
import { askProduct, productAvailable } from "@/lib/chat/chatBridge";
import { grabSourceFrame } from "@/lib/media/grabSourceFrame";
import { productFix } from "@/lib/coach/productFix";
import { getFormat } from "@/lib/models/formats";
import { captureFrames } from "@/lib/playback/compositor";

const FPS = 30;

export type AddStep = { stage: "reading"; done: number } | { stage: "framing" };

function meanAbsDiff(a: Uint8Array, b: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += Math.abs(b[i] - a[i]);
  }
  return sum / a.length / 255;
}

export async function prepareAdd(
  project: VideoProject,
  urls: Record<string, string>,
  stretch: { start: number; end: number },
  signal?: AbortSignal,
  onStep?: (step: AddStep) => void,
): Promise<{ segments: AddSegment[]; framed: boolean }> {
  const fallback = (): { segments: AddSegment[]; framed: boolean } => ({
    segments: [{ start: stretch.start, end: stretch.end, pan: { x: 0, y: 0 } }],
    framed: false,
  });

  try {
    const template = project.clips[0];
    if (!template) return fallback();
    const url = urls[template.assetId];
    if (!url) return fallback();

    const probe = {
      ...structuredClone(template),
      id: "probe",
      inPoint: 0,
      outPoint: template.duration,
      speed: 1,
      zoom: 1,
      pan: { x: 0, y: 0 },
      reframe: null,
      transition: { ...template.transition, type: "none" as const },
    };
    const probeProject: VideoProject = {
      ...project,
      clips: [probe],
      cues: [],
      overlays: [],
      voiceovers: [],
      music: null,
    };

    const format = getFormat(project.formatId);
    const fw = format.width;
    const fh = format.height;
    const scale = 96 / Math.max(fw, fh);
    let w = Math.round(fw * scale);
    let h = Math.round(fh * scale);
    if (w % 2 !== 0) w -= 1;
    if (h % 2 !== 0) h -= 1;
    if (w < 2) w = 2;
    if (h < 2) h = 2;

    const greysBetween = async (
      from: number,
      to: number,
      fps: number,
      onProgress?: (done: number) => void,
    ): Promise<Uint8Array[]> => {
      const greys: Uint8Array[] = [];
      const expected = Math.max(1, Math.round((to - from) * fps));
      try {
        const canvas = new OffscreenCanvas(w, h);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("no ctx");
        await captureFrames({
          project: probeProject,
          urls,
          frame: { width: w, height: h },
          fps,
          from,
          to,
          images: () => undefined,
          includeCaptions: false,
          includeOverlays: false,
          format: "image/jpeg",
          quality: 0.7,
          signal,
          onFrame: async (d) => {
            const ab = new ArrayBuffer(d.length);
            new Uint8Array(ab).set(d);
            const blob = new Blob([ab], { type: "image/jpeg" });
            const bitmap = await createImageBitmap(blob);
            ctx.clearRect(0, 0, w, h);
            ctx.drawImage(bitmap, 0, 0, w, h);
            bitmap.close();
            const imageData = ctx.getImageData(0, 0, w, h);
            const data = imageData.data;
            const grey = new Uint8Array(w * h);
            for (let i = 0, j = 0; i < data.length; i += 4, j++) {
              grey[j] = (data[i] + data[i + 1] + data[i + 2]) / 3;
            }
            greys.push(grey);
            if (onProgress) {
              onProgress(Math.min(1, greys.length / expected));
            }
          },
        });
      } catch {
        // capture failed
      }
      return greys;
    };

    const greys = await greysBetween(stretch.start, stretch.end, FPS, (done) => {
      onStep?.({ stage: "reading", done });
    });
    const cuts: number[] = [];
    
    if (greys.length >= 2) {
      const diffs: number[] = [];
      for (let i = 0; i < greys.length - 1; i++) {
        diffs.push(meanAbsDiff(greys[i], greys[i + 1]));
      }
      
      const coarseIndices = changesIn(diffs);
      
      for (const i of coarseIndices) {
        if (signal?.aborted) break;
        
        const a = stretch.start + i / FPS;
        const fine = await greysBetween(a, a + 1 / FPS + 0.004, 300);
        
        if (fine.length >= 3) {
          const first = fine[0];
          const last = fine[fine.length - 1];
          let cutTime = stretch.start + (i + 1) / FPS;
          
          for (let j = 1; j < fine.length; j++) {
            const dToFirst = meanAbsDiff(first, fine[j]);
            const dToLast = meanAbsDiff(last, fine[j]);
            if (dToLast < dToFirst) {
              cutTime = a + j / 300;
              break;
            }
          }
          cuts.push(cutTime);
        } else {
          cuts.push(stretch.start + (i + 1) / FPS);
        }
      }
    }

    const parts = fitShots(stretch.start, stretch.end, cuts).map((p) => ({
      ...p,
      pan: { x: 0, y: 0 },
    }));

    let framed = false;
    onStep?.({ stage: "framing" });
    if (productAvailable()) {
      const frameAspect = format.width / format.height;
      const candidates = parts.filter((p) => p.end - p.start >= 1).slice(0, 3);
      for (const part of candidates) {
        if (signal?.aborted) break;
        try {
          const t = (part.start + part.end) / 2;
          const jpeg = await grabSourceFrame(url, t, 640);
          const sight = jpeg ? await askProduct({ time: t, jpeg }) : null;
          if (sight) framed = true;
          const fix = productFix(
            { width: template.width, height: template.height, zoom: 1, pan: { x: 0, y: 0 }, reframe: null },
            frameAspect,
            sight,
          );
          if (fix.kind === "cut") part.pan = fix.pan;
        } catch {
          // leave this part's pan at 0
        }
      }
    }

    return { segments: parts, framed };
  } catch {
    return fallback();
  }
}
