"use client";
import { useEffect, useRef, useState } from "react";
import { useRecap } from "@/lib/recap/recapStore";
import { PHOTO_SECONDS } from "@/lib/recap/photos";
import { drawTextOverlay } from "@/lib/captions/renderer";
import { ensureFontsLoaded } from "@/lib/captions/fonts";
import { trailerOverlays } from "@/lib/recap/trailerDressing";

type Segment = { kind: "venue"; blob: Blob } | { kind: "photo"; blob: Blob };

export function ReelPreview() {
  const hookWords = useRecap((s) => s.hookWords);
  const polish = useRecap((s) => s.polish);
  const photos = useRecap((s) => s.photos);
  const opener = useRecap((s) => s.opener);
  const shotSeconds = useRecap((s) => s.shotSeconds);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);

  const hasSegments = (opener && shotSeconds > 0) || photos.length > 0;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const words = hookWords.trim();

    const segments: Segment[] = [];
    const venue: Segment | null = opener && shotSeconds > 0 ? { kind: "venue", blob: opener.blob } : null;
    const photoSegs: Segment[] = photos.map((p) => ({ kind: "photo", blob: p.blob }));
    if (polish.photosFirst) {
      segments.push(...photoSegs);
      if (venue) segments.push(venue);
    } else {
      if (venue) segments.push(venue);
      segments.push(...photoSegs);
    }
    const segDuration = (s: Segment) => (s.kind === "venue" ? shotSeconds : PHOTO_SECONDS);

    let alive = true;
    let objectUrl: string | null = null;
    let video: HTMLVideoElement | null = null;
    let raf = 0;

    const drawCover = (img: CanvasImageSource, w: number, h: number, dx: number, dy: number, dw: number, dh: number) => {
      const scale = Math.max(540 / w, 960 / h);
      const sw = w * scale;
      const sh = h * scale;
      ctx.drawImage(img, dx, dy, dw, dh, (540 - sw) / 2, (960 - sh) / 2, sw, sh);
    };

    const drawWords = async (time: number) => {
      if (!words) return;
      await ensureFontsLoaded();
      if (!alive) return;
      const overlay = trailerOverlays([{ start: 0, end: 3, name: "" }], "", words, polish.punchy, polish.titleStyle)[0];
      if (overlay) drawTextOverlay(ctx, overlay, { width: 540, height: 960 }, time);
    };

    const drawStill = async () => {
      ctx.fillStyle = "#111";
      ctx.fillRect(0, 0, 540, 960);
      const seg = segments[0];
      if (seg) {
        try {
          if (seg.kind === "photo") {
            const bitmap = await createImageBitmap(seg.blob);
            if (!alive) return;
            drawCover(bitmap, bitmap.width, bitmap.height, 0, 0, bitmap.width, bitmap.height);
          } else {
            objectUrl = URL.createObjectURL(seg.blob);
            video = document.createElement("video");
            video.muted = true;
            video.playsInline = true;
            video.preload = "auto";
            video.src = objectUrl;
            video.load();
            await new Promise<void>((resolve, reject) => {
              const t = setTimeout(() => reject(new Error("timeout")), 4000);
              video!.onloadeddata = () => { clearTimeout(t); resolve(); };
              video!.onerror = () => { clearTimeout(t); reject(new Error("load failed")); };
            });
            if (!alive) return;
            video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
            await new Promise<void>((resolve, reject) => {
              const t = setTimeout(() => reject(new Error("seek timeout")), 4000);
              video!.onseeked = () => { clearTimeout(t); resolve(); };
              video!.onerror = () => { clearTimeout(t); reject(new Error("seek failed")); };
            });
            if (!alive) return;
            drawCover(video, video.videoWidth, video.videoHeight, 0, 0, video.videoWidth, video.videoHeight);
          }
        } catch { /* keep fill */ }
      }
      await drawWords(1);
    };

    if (!playing) {
      void drawStill();
      document.fonts.ready.then(() => { if (alive && !playing) void drawStill(); });
    } else {
      const total = segments.reduce((sum, s) => sum + segDuration(s), 0);
      const start = performance.now();
      const urls: string[] = [];
      const loop = async (now: number) => {
        if (!alive) return;
        const t = (now - start) / 1000;
        if (t >= total) {
          setPlaying(false);
          return;
        }
        let acc = 0;
        let seg: Segment | null = null;
        let local = 0;
        for (const s of segments) {
          const d = segDuration(s);
          if (t < acc + d) { seg = s; local = t - acc; break; }
          acc += d;
        }
        ctx.fillStyle = "#111";
        ctx.fillRect(0, 0, 540, 960);
        if (seg) {
          try {
            if (seg.kind === "photo") {
              const bitmap = await createImageBitmap(seg.blob);
              if (!alive) return;
              const scale = Math.max(540 / bitmap.width, 960 / bitmap.height);
              const sw = bitmap.width * scale;
              const sh = bitmap.height * scale;
              const spare = Math.max(0, sw - 540);
              const dx = (540 - sw) / 2 + (local / PHOTO_SECONDS) * spare;
              ctx.drawImage(bitmap, dx, (960 - sh) / 2, sw, sh);
            } else {
              if (!video) {
                const url = URL.createObjectURL(seg.blob);
                urls.push(url);
                video = document.createElement("video");
                video.muted = true;
                video.playsInline = true;
                video.preload = "auto";
                video.src = url;
                video.load();
                await new Promise<void>((resolve, reject) => {
                  const to = setTimeout(() => reject(new Error("timeout")), 4000);
                  video!.onloadeddata = () => { clearTimeout(to); resolve(); };
                  video!.onerror = () => { clearTimeout(to); reject(new Error("load failed")); };
                });
                if (!alive) return;
                void video.play().catch(() => {});
              }
              if (video.readyState >= 2) {
                drawCover(video, video.videoWidth, video.videoHeight, 0, 0, video.videoWidth, video.videoHeight);
              }
            }
          } catch { /* keep fill */ }
        }
        if (t < 3) await drawWords(t);
        if (alive) raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      return () => {
        alive = false;
        cancelAnimationFrame(raf);
        if (video) video.pause();
        urls.forEach((u) => URL.revokeObjectURL(u));
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      };
    }
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      if (video) video.pause();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [playing, photos, opener, shotSeconds, polish.photosFirst, hookWords, polish.titleStyle, polish.punchy]);

  return (
    <div className="space-y-1.5">
      <canvas
        ref={canvasRef}
        width={540}
        height={960}
        className="mx-auto block w-[190px] rounded-[14px] border border-white/25"
        data-reel-preview
      />
      <button
        type="button"
        data-reel-preview-play
        className="mx-auto mt-2 flex h-[36px] items-center justify-center rounded-[10px] border border-white/25 px-4 text-[14px] text-white disabled:opacity-40"
        disabled={!hasSegments}
        onClick={() => setPlaying((p) => !p)}
      >
        {playing ? "Stop" : "Play the opening"}
      </button>
    </div>
  );
}
