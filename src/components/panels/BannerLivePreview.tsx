"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildBannerOverlays, type BannerOverlaySpec } from "@/lib/banners/bannerOverlays";
import { drawTextOverlay, imageOverlayRect, type Frame } from "@/lib/captions/renderer";
import { ensureFontsLoaded } from "@/lib/captions/fonts";
import { computePlacement } from "@/lib/models/placement";
import { getFormat } from "@/lib/models/formats";
import { toProjectTime, toSourceTime, type ClipLayout } from "@/lib/models/timeline";
import { TIKTOK_SEARCH_CLEAR_Y } from "@/lib/banners/bannerLooks";

interface BannerLivePreviewProps {
  videoUrl: string | null;
  stillFrame: string | null;
  spec: BannerOverlaySpec;
  showAfter: boolean;
  onToggleAfter: (v: boolean) => void;
  playing: boolean;
  layout: ClipLayout | null;
  onPlayTime?: (t: number) => void;
}

function drawBannerFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  frame: Frame,
  spec: BannerOverlaySpec,
  showAfter: boolean,
) {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, frame.width, frame.height);

  const placement = computePlacement(
    { width: Math.max(1, spec.sourceWidth), height: Math.max(1, spec.sourceHeight) },
    spec.clip ?? { zoom: 1, pan: { x: 0, y: 0 } },
    frame,
  );
  ctx.drawImage(
    source,
    placement.dx,
    placement.dy,
    placement.dw,
    placement.dh,
  );

  if (showAfter) {
    const plan = buildBannerOverlays(spec);
    const rect = imageOverlayRect(plan.coverOverlay, frame, plan.coverOverlay.start);
    ctx.fillStyle = spec.coverColor;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    drawTextOverlay(ctx, plan.textOverlay, frame, plan.textOverlay.start);
  }

  if (spec.safeTopTikTok !== false) {
    const y = TIKTOK_SEARCH_CLEAR_Y * frame.height;
    ctx.strokeStyle = "#f59e0b";
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(frame.width, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#f59e0b";
    ctx.font = "10px sans-serif";
    ctx.fillText("Clear of TikTok search", 4, y - 4);
  }
}

export function BannerLivePreview({
  videoUrl,
  stillFrame,
  spec,
  showAfter,
  onToggleAfter,
  playing,
  layout,
  onPlayTime,
}: BannerLivePreviewProps) {
  const format = getFormat(spec.formatId);
  const previewH = 480;
  const previewW = Math.max(120, Math.round(480 * (format.width / format.height)));
  const frame: Frame = useMemo(() => ({ width: previewW, height: previewH }), [previewW, previewH]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [loadedStill, setLoadedStill] = useState<{ src: string; img: HTMLImageElement } | null>(null);
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureFontsLoaded().then(() => {
      if (!cancelled) {
        setFontsReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!stillFrame) {
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (!cancelled) {
        setLoadedStill({ src: stillFrame, img });
      }
    };
    img.src = stillFrame;
    return () => {
      cancelled = true;
    };
  }, [stillFrame]);

  const stillImg = stillFrame && loadedStill?.src === stillFrame ? loadedStill.img : null;

  useEffect(() => {
    if (playing) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    const source = stillImg ?? videoRef.current;
    if (!source) {
      return;
    }
    drawBannerFrame(ctx, source, frame, spec, showAfter);
  }, [playing, stillImg, frame, spec, showAfter, fontsReady]);

  useEffect(() => {
    if (!playing || !videoUrl) {
      return;
    }
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const srcStart = layout ? toSourceTime(layout, spec.start) : spec.start;
    const srcEnd = layout ? toSourceTime(layout, spec.end) : spec.end;

    video.currentTime = srcStart;
    video.muted = true;
    video.play().catch(() => {});

    let rafId = 0;
    let cancelled = false;

    const loop = () => {
      if (cancelled) {
        return;
      }
      const t = video.currentTime;
      if (t >= srcEnd) {
        video.currentTime = srcStart;
      }
      const projectSec = layout ? toProjectTime(layout, t) : t;
      if (onPlayTime) {
        onPlayTime(projectSec);
      }
      drawBannerFrame(ctx, video, frame, spec, showAfter);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      video.pause();
    };
  }, [playing, videoUrl, layout, spec, showAfter, frame, onPlayTime]);

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="inline-flex rounded-full border border-white/15 bg-sys-gray5 p-0.5">
        <button
          type="button"
          data-banner-before
          onClick={() => onToggleAfter(false)}
          className={`text-[12px] font-semibold px-3 py-1 rounded-full ${!showAfter ? "bg-white text-black" : "text-white"}`}
        >
          Before
        </button>
        <button
          type="button"
          data-banner-after
          onClick={() => onToggleAfter(true)}
          className={`text-[12px] font-semibold px-3 py-1 rounded-full ${showAfter ? "bg-white text-black" : "text-white"}`}
        >
          After
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={previewW}
        height={previewH}
        className="block max-h-[210px] w-auto rounded-lg border border-white/15 bg-black"
        data-banner-preview
      />
      <video
        ref={videoRef}
        src={videoUrl ?? undefined}
        muted
        playsInline
        preload="auto"
        className="hidden"
      />
    </div>
  );
}
