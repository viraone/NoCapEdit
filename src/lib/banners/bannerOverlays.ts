import type { ImageOverlay, TextOverlay, FontKey } from "@/lib/models/project";
import { TEXT_FONT_SIZE_RANGE, createImageOverlay, createTextOverlay } from "@/lib/models/project";
import { computePlacement } from "@/lib/models/placement";
import { getFormat } from "@/lib/models/formats";
import { buildSolidPngBytes } from "@/lib/banners/solidPng";
import { clampBannerCenterY } from "@/lib/banners/bannerLooks";
import type { FracBox } from "@/lib/watermark/applyMark";
import { uid } from "@/lib/utils/id";

/** Input for building a banner cover + text overlay pair. */
export interface BannerOverlaySpec {
  text: string;
  box: FracBox;
  innerBox: FracBox;
  boxColor: string | null;
  textColor: string;
  coverColor: string;
  hasBox: boolean;
  start: number;
  end: number;
  sourceWidth: number;
  sourceHeight: number;
  formatId: string;
  clip?: { zoom: number; pan: { x: number; y: number } };
  fontFamily?: FontKey;
  fontSize?: number;
  variant?: "title" | "banner";
  boxLook?: "sticker";
  rotation?: number;
  uppercase?: boolean;
  maxWidth?: number;
  safeTopTikTok?: boolean;
}

/** Result of building banner overlays: asset id, PNG bytes, and overlay objects. */
export interface BannerOverlayPlan {
  assetId: string;
  pngBytes: Uint8Array;
  coverOverlay: ImageOverlay;
  textOverlay: TextOverlay;
}

/**
 * Builds a banner cover image overlay and a text overlay from a user-dragged box.
 * Maps source-frame fractions to project-frame fractions via clip placement.
 */
export function buildBannerOverlays(spec: BannerOverlaySpec): BannerOverlayPlan {
  const frame = getFormat(spec.formatId);
  const placement = computePlacement(
    { width: Math.max(1, spec.sourceWidth), height: Math.max(1, spec.sourceHeight) },
    spec.clip ?? { zoom: 1, pan: { x: 0, y: 0 } },
    frame,
  );

  function mapRect(r: FracBox) {
    const fx = (placement.dx + r.x * placement.dw) / frame.width;
    const fy = (placement.dy + r.y * placement.dh) / frame.height;
    const fw = (r.w * placement.dw) / frame.width;
    const fh = (r.h * placement.dh) / frame.height;
    return { fx, fy, fw, fh };
  }

  const coverRect = mapRect(spec.box);
  const bleedX = 0.008;
  const bleedY = 0.005;
  let cx0 = coverRect.fx - bleedX;
  let cy0 = coverRect.fy - bleedY;
  let cx1 = coverRect.fx + coverRect.fw + bleedX;
  let cy1 = coverRect.fy + coverRect.fh + bleedY;

  cx0 = Math.max(0, cx0);
  cy0 = Math.max(0, cy0);
  cx1 = Math.min(1, cx1);
  cy1 = Math.min(1, cy1);

  if (cx1 - cx0 < 0.02) {
    const mid = (cx0 + cx1) / 2;
    cx0 = Math.max(0, mid - 0.01);
    cx1 = Math.min(1, mid + 0.01);
  }
  if (cy1 - cy0 < 0.01) {
    const mid = (cy0 + cy1) / 2;
    cy0 = Math.max(0, mid - 0.005);
    cy1 = Math.min(1, mid + 0.005);
  }

  const cx = (cx0 + cx1) / 2;
  const cy = (cy0 + cy1) / 2;
  const cw = cx1 - cx0;
  const ch = cy1 - cy0;
  const coverAspect = (cw * frame.width) / Math.max(1, ch * frame.height);

  const assetId = uid("asset");
  const pngBytes = buildSolidPngBytes(
    16,
    Math.max(4, Math.min(256, Math.round(16 / Math.max(0.05, coverAspect)))),
    spec.coverColor,
  );

  const start = Math.max(0, spec.start);
  const end = Math.max(start + 0.25, spec.end);

  const coverOverlay = createImageOverlay(
    { assetId, name: "Banner cover", aspect: coverAspect },
    start,
    end,
  );
  coverOverlay.x = cx;
  coverOverlay.y = cy;
  coverOverlay.width = cw;
  coverOverlay.layer = "front";
  coverOverlay.rotation = 0;
  coverOverlay.opacity = 1;

  const inner = mapRect(spec.innerBox);
  const ix = inner.fx;
  const iy = inner.fy;
  const iw = inner.fw;
  const ih = inner.fh;

  const lines = Math.max(
    1,
    spec.text.split(/\r?\n/).filter((l) => l.trim().length > 0).length,
  );
  const rawFontSize = spec.hasBox ? (ih * 0.65) / lines : (ih * 0.8) / lines;
  let fontSize: number;
  if (typeof spec.fontSize === "number") {
    const minFs = Math.max(TEXT_FONT_SIZE_RANGE.min, 0.018);
    const maxFs = Math.min(TEXT_FONT_SIZE_RANGE.max, 0.09);
    fontSize = Math.min(maxFs, Math.max(minFs, spec.fontSize));
  } else {
    fontSize = Math.min(
      Math.min(TEXT_FONT_SIZE_RANGE.max, 0.08),
      Math.max(Math.max(TEXT_FONT_SIZE_RANGE.min, 0.02), rawFontSize),
    );
  }

  const variant = spec.variant ?? "title";
  const textOverlay = createTextOverlay(variant, start, end);
  textOverlay.text = spec.text;
  textOverlay.x = Math.min(0.95, Math.max(0.05, ix + iw / 2));
  
  const estHeight = Math.max(ih, fontSize * lines * 1.6);
  const rawCenterY = Math.min(0.95, Math.max(0.05, iy + ih / 2));
  textOverlay.y = clampBannerCenterY(rawCenterY, estHeight, spec.safeTopTikTok !== false);
  
  textOverlay.color = spec.textColor;
  textOverlay.background = spec.hasBox ? spec.boxColor : null;
  textOverlay.bold = true;
  textOverlay.layer = "front";
  textOverlay.fontSize = fontSize;
  textOverlay.align = "center";
  
  textOverlay.fontFamily = spec.fontFamily ?? textOverlay.fontFamily;
  textOverlay.rotation = spec.rotation ?? 0;
  textOverlay.uppercase = Boolean(spec.uppercase);
  
  if (spec.boxLook === "sticker") {
    textOverlay.boxLook = "sticker";
  } else {
    delete textOverlay.boxLook;
  }
  
  textOverlay.maxWidth = spec.maxWidth ?? Math.min(0.92, Math.max(0.45, iw + 0.04));

  return { assetId, pngBytes, coverOverlay, textOverlay };
}
