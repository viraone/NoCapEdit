import { describe, expect, it } from "vitest";
import { buildBannerOverlays } from "@/lib/banners/bannerOverlays";
import { buildSolidPngBytes } from "@/lib/banners/solidPng";

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

function hasPngSignature(bytes: Uint8Array): boolean {
  return PNG_SIGNATURE.every((v, i) => bytes[i] === v);
}

describe("buildSolidPngBytes", () => {
  it("returns PNG signature", () => {
    const bytes = buildSolidPngBytes(4, 4, "#ffffff");
    expect(hasPngSignature(bytes)).toBe(true);
  });

  it("clamps dimensions to 1..4096", () => {
    const small = buildSolidPngBytes(0, 0, "#000000");
    expect(hasPngSignature(small)).toBe(true);

    const large = buildSolidPngBytes(5000, 5000, "#000000");
    expect(hasPngSignature(large)).toBe(true);
  });

  it("handles invalid hex safely", () => {
    const bytes = buildSolidPngBytes(4, 4, "not-a-hex");
    expect(hasPngSignature(bytes)).toBe(true);
  });
});

const baseSpec = {
  text: "Hello World",
  box: { x: 0.1, y: 0.1, w: 0.8, h: 0.2 },
  innerBox: { x: 0.15, y: 0.12, w: 0.7, h: 0.16 },
  boxColor: "#4cdb83",
  textColor: "#000000",
  coverColor: "#000000",
  hasBox: true,
  start: 0,
  end: 3.97,
  sourceWidth: 1080,
  sourceHeight: 1920,
  formatId: "tiktok",
};

describe("buildBannerOverlays", () => {
  it("builds cover and text overlays for a 9:16 video", () => {
    const plan = buildBannerOverlays(baseSpec);

    expect(plan.coverOverlay.kind).toBe("image");
    expect(plan.coverOverlay.layer).toBe("front");
    expect(plan.coverOverlay.assetId).toBe(plan.assetId);
    expect(plan.coverOverlay.width).toBeGreaterThan(0.8);
    expect(plan.coverOverlay.start).toBe(0);
    expect(plan.coverOverlay.end).toBe(3.97);

    expect(hasPngSignature(plan.pngBytes)).toBe(true);

    expect(plan.textOverlay.kind).toBe("text");
    expect(plan.textOverlay.variant).toBe("title");
    expect(plan.textOverlay.layer).toBe("front");
    expect(plan.textOverlay.bold).toBe(true);
    expect(plan.textOverlay.color).toBe("#000000");
    expect(plan.textOverlay.background).toBe("#4cdb83");
    expect(plan.textOverlay.boxLook).toBeUndefined();
    expect(plan.textOverlay.start).toBe(0);
    expect(plan.textOverlay.end).toBe(3.97);
    expect(plan.textOverlay.text).toBe(baseSpec.text);
  });

  it("sets background to null when hasBox is false", () => {
    const plan = buildBannerOverlays({ ...baseSpec, hasBox: false });
    expect(plan.textOverlay.background).toBeNull();
    expect(plan.coverOverlay.kind).toBe("image");
  });

  it("maps placement based on clip zoom and pan", () => {
    const narrowBox = { x: 0.35, y: 0.2, w: 0.3, h: 0.1 };
    const narrowInner = { x: 0.38, y: 0.21, w: 0.24, h: 0.08 };

    const planNo = buildBannerOverlays({
      ...baseSpec,
      box: narrowBox,
      innerBox: narrowInner,
      clip: { zoom: 1, pan: { x: 0, y: 0 } },
    });

    const planWith = buildBannerOverlays({
      ...baseSpec,
      box: narrowBox,
      innerBox: narrowInner,
      clip: { zoom: 1.5, pan: { x: 0.1, y: -0.05 } },
    });

    expect(planWith.coverOverlay.x).toBeGreaterThan(planNo.coverOverlay.x);
    expect(planWith.textOverlay.x).toBeGreaterThan(planNo.textOverlay.x);
  });
});
