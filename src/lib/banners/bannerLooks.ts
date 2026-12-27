import type { FontKey } from "@/lib/models/project";
import { BAR_RED, STICKER_INK, STICKER_YELLOW } from "@/lib/captions/bannerLook";

/**
 * Identifies a predefined banner visual style.
 */
export type BannerLookId =
  | "original"
  | "yellow-sticker"
  | "red-bar"
  | "white-box"
  | "black-box"
  | "words-only";

/**
 * Configuration preset for a banner look.
 */
export interface BannerLookPreset {
  id: BannerLookId;
  label: string;
  hasBox: boolean;
  boxColor: string | null;
  textColor: string;
  variant: "title" | "banner";
  fontFamily: FontKey;
  rotation: number;
  uppercase: boolean;
  boxLook?: "sticker";
  maxWidth?: number;
}

/**
 * Vertical fraction to clear the TikTok search bar.
 */
export const TIKTOK_SEARCH_CLEAR_Y = 0.148;

/**
 * Standard color dots for banner customization.
 */
export const BANNER_COLOR_DOTS = [
  "#4cdb83",
  "#facc15",
  "#ef4444",
  "#ffffff",
  "#111111",
] as const;

/**
 * List of available banner look presets.
 */
export const BANNER_LOOKS: BannerLookPreset[] = [
  {
    id: "original",
    label: "Original",
    hasBox: true,
    boxColor: "#4cdb83",
    textColor: "#000000",
    variant: "title",
    fontFamily: "montserrat",
    rotation: 0,
    uppercase: false,
  },
  {
    id: "yellow-sticker",
    label: "Yellow sticker",
    hasBox: true,
    boxColor: STICKER_YELLOW,
    textColor: STICKER_INK,
    variant: "banner",
    fontFamily: "montserrat",
    rotation: -3,
    uppercase: true,
    boxLook: "sticker",
    maxWidth: 0.8,
  },
  {
    id: "red-bar",
    label: "Red bar",
    hasBox: true,
    boxColor: BAR_RED,
    textColor: "#ffffff",
    variant: "banner",
    fontFamily: "inter",
    rotation: 0,
    uppercase: false,
    maxWidth: 1,
  },
  {
    id: "white-box",
    label: "White box",
    hasBox: true,
    boxColor: "#ffffff",
    textColor: "#111111",
    variant: "title",
    fontFamily: "montserrat",
    rotation: 0,
    uppercase: false,
  },
  {
    id: "black-box",
    label: "Black box",
    hasBox: true,
    boxColor: "#111111",
    textColor: "#ffffff",
    variant: "title",
    fontFamily: "montserrat",
    rotation: 0,
    uppercase: false,
  },
  {
    id: "words-only",
    label: "Words only",
    hasBox: false,
    boxColor: null,
    textColor: "#ffffff",
    variant: "title",
    fontFamily: "montserrat",
    rotation: 0,
    uppercase: false,
  },
];

/**
 * Resolves the final style for a banner look, handling the "original" case
 * by merging detected properties.
 */
export function resolveBannerStyle(
  lookId: BannerLookId,
  detected: { hasBox: boolean; boxColor: string | null; textColor: string }
): BannerLookPreset {
  if (lookId === "original") {
    return {
      ...BANNER_LOOKS[0],
      hasBox: detected.hasBox,
      boxColor: detected.hasBox ? (detected.boxColor ?? "#4cdb83") : null,
      textColor: detected.textColor,
    };
  }
  return BANNER_LOOKS.find((p) => p.id === lookId) ?? BANNER_LOOKS[0];
}

/**
 * Clamps the vertical center of a banner to ensure it stays within safe bounds.
 */
export function clampBannerCenterY(
  centerY: number,
  boxHeightFrac: number,
  safeTopTikTok = true
): number {
  const h = Math.max(0.02, Math.min(0.6, boxHeightFrac));
  const minY = safeTopTikTok ? TIKTOK_SEARCH_CLEAR_Y + h / 2 : h / 2;
  return Math.min(0.92, Math.max(minY, centerY));
}
