import type { FontKey } from "@/lib/models/project";
import type { BurnedBannerReading } from "@/lib/banners/readBurnedBanner";
import { resolveBannerStyle, type BannerLookId } from "@/lib/banners/bannerLooks";
import type { BannerOverlaySpec } from "@/lib/banners/bannerOverlays";

/**
 * Mutable draft state for a banner, derived from a burned reading.
 */
export interface BannerDraft {
  lookId: BannerLookId;
  text: string;
  hasBox: boolean;
  boxColor: string;
  textColor: string;
  coverColor: string;
  fontFamily: FontKey;
  fontSize: number;
  variant: "title" | "banner";
  boxLook?: "sticker";
  rotation: number;
  uppercase: boolean;
  maxWidth?: number;
  start: number;
  end: number;
}

/**
 * Creates an initial banner draft from a burned banner reading.
 */
export function createBannerDraft(
  reading: BurnedBannerReading,
  start: number,
  end: number,
): BannerDraft {
  const lines = Math.max(
    1,
    reading.text.split(/\r?\n/).filter((l) => l.trim().length > 0).length,
  );
  const autoSize = Math.min(
    0.075,
    Math.max(
      0.022,
      Number(
        ((reading.innerBox.h * (reading.hasBox ? 0.65 : 0.8)) / lines).toFixed(3),
      ),
    ),
  );
  return {
    lookId: "original",
    text: reading.text,
    hasBox: reading.hasBox,
    boxColor: reading.boxColor ?? "#4cdb83",
    textColor: reading.textColor,
    coverColor: reading.coverColor,
    fontFamily: "montserrat",
    fontSize: autoSize,
    variant: "title",
    boxLook: undefined,
    rotation: 0,
    uppercase: false,
    maxWidth: undefined,
    start: Number(start.toFixed(2)),
    end: Number(end.toFixed(2)),
  };
}

/**
 * Applies a banner look preset to a draft, merging detected properties.
 */
export function applyLookToDraft(
  draft: BannerDraft,
  lookId: BannerLookId,
  reading: BurnedBannerReading,
): BannerDraft {
  const s = resolveBannerStyle(lookId, reading);
  return {
    ...draft,
    lookId,
    hasBox: s.hasBox,
    boxColor: s.boxColor ?? draft.boxColor,
    textColor: s.textColor,
    fontFamily: s.fontFamily,
    variant: s.variant,
    boxLook: s.boxLook,
    rotation: s.rotation,
    uppercase: s.uppercase,
    maxWidth: s.maxWidth,
  };
}

/**
 * Converts a banner draft and reading into a banner overlay spec.
 */
export function draftToOverlaySpec(
  draft: BannerDraft,
  reading: BurnedBannerReading,
  formatId: string,
  clip?: { zoom: number; pan: { x: number; y: number } },
): BannerOverlaySpec {
  return {
    text: draft.text,
    box: reading.box,
    innerBox: reading.innerBox,
    boxColor: draft.hasBox ? draft.boxColor : null,
    textColor: draft.textColor,
    coverColor: draft.coverColor,
    hasBox: draft.hasBox,
    start: draft.start,
    end: draft.end,
    sourceWidth: reading.sourceWidth,
    sourceHeight: reading.sourceHeight,
    formatId,
    clip,
    fontFamily: draft.fontFamily,
    fontSize: draft.fontSize,
    variant: draft.variant,
    boxLook: draft.boxLook,
    rotation: draft.rotation,
    uppercase: draft.uppercase,
    maxWidth: draft.maxWidth,
    safeTopTikTok: true,
  };
}
