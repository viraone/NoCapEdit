import { afterEach, describe, expect, it, vi } from "vitest";
import { drawCover } from "@/lib/coach/coverArt";
import type { CoverStyle } from "@/lib/coach/coverArt";

interface TextRecord {
  kind: "fill" | "stroke";
  fillStyle: unknown;
  strokeStyle: unknown;
  shadowColor: unknown;
  shadowBlur: unknown;
}

interface Gradient {
  addColorStop(offset: number, colour: string): void;
}

interface Ctx {
  fillStyle: unknown;
  strokeStyle: unknown;
  lineWidth: number;
  lineJoin: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  shadowColor: unknown;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  drawImage: (...args: unknown[]) => void;
  save: () => void;
  restore: () => void;
  beginPath: () => void;
  closePath: () => void;
  moveTo: (...args: unknown[]) => void;
  lineTo: (...args: unknown[]) => void;
  arcTo: (...args: unknown[]) => void;
  fill: () => void;
  clip: () => void;
  measureText: (t: string) => { width: number };
  createLinearGradient: (...args: unknown[]) => Gradient;
  fillText: (...args: unknown[]) => void;
  strokeText: (...args: unknown[]) => void;
}

class StubImage {
  width = 1080;
  height = 1920;
  naturalWidth = 1080;
  naturalHeight = 1920;
  onload?: () => void;
  set src(_value: string) {
    queueMicrotask(() => this.onload?.());
  }
}

async function record(style: CoverStyle) {
  const calls: TextRecord[] = [];
  const stops: [number, string][] = [];
  let gradientCalls = 0;

  const ctx: Ctx = {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    lineJoin: "miter",
    font: "10px sans-serif",
    textAlign: "start",
    textBaseline: "alphabetic",
    shadowColor: "transparent",
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    drawImage: () => {},
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arcTo: () => {},
    fill: () => {},
    clip: () => {},
    measureText: (t: string) => ({ width: t.length * 10 }),
    createLinearGradient: () => {
      gradientCalls += 1;
      const gradient: Gradient = {
        addColorStop: (offset: number, colour: string) => {
          stops.push([offset, colour]);
        },
      };
      return gradient;
    },
    fillText: () => {
      calls.push({
        kind: "fill",
        fillStyle: ctx.fillStyle,
        strokeStyle: ctx.strokeStyle,
        shadowColor: ctx.shadowColor,
        shadowBlur: ctx.shadowBlur,
      });
    },
    strokeText: () => {
      calls.push({
        kind: "stroke",
        fillStyle: ctx.fillStyle,
        strokeStyle: ctx.strokeStyle,
        shadowColor: ctx.shadowColor,
        shadowBlur: ctx.shadowBlur,
      });
    },
  };

  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob: (cb: (blob: Blob) => void) => cb(new Blob(["x"])),
  };

  const documentStub = {
    createElement: () => canvas,
    fonts: { load: async () => [] },
  };

  vi.stubGlobal("Image", StubImage);
  vi.stubGlobal("document", documentStub);

  await drawCover("data:image/jpeg;base64,AA", "BIG NIGHT", "low", style, "montserrat", null, 1);

  return { calls, stops, gradients: gradientCalls };
}

describe("drawCover effects", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("outline-white", async () => {
    const { calls } = await record("outline-white" as CoverStyle);
    const strokes = calls.filter((c) => c.kind === "stroke");
    const fills = calls.filter((c) => c.kind === "fill");
    expect(strokes.length).toBeGreaterThan(0);
    expect(fills.length).toBe(0);
    for (const s of strokes) {
      expect(s.strokeStyle).toBe("#ffffff");
    }
  });

  it("glow-pink", async () => {
    const { calls } = await record("glow-pink" as CoverStyle);
    const fills = calls.filter((c) => c.kind === "fill");
    const glowing = fills.filter(
      (c) => c.shadowColor === "#ff2bd6" && (c.shadowBlur as number) > 0,
    );
    expect(glowing.length).toBeGreaterThanOrEqual(2);
    const last = fills[fills.length - 1];
    expect(last.fillStyle).toBe("#fff0fb");
    expect(last.shadowBlur).toBe(0);
  });

  it("grad-sunset", async () => {
    const { calls, stops, gradients } = await record("grad-sunset" as CoverStyle);
    expect(gradients).toBe(1);
    expect(stops).toEqual([
      [0, "#ffe600"],
      [0.5, "#ff7a00"],
      [1, "#ff2d55"],
    ]);
    const fills = calls.filter((c) => c.kind === "fill");
    const last = fills[fills.length - 1];
    expect(typeof last.fillStyle).toBe("object");
  });

  it("white", async () => {
    const { calls, gradients } = await record("white" as CoverStyle);
    expect(gradients).toBe(0);
    const fills = calls.filter((c) => c.kind === "fill");
    for (const f of fills) {
      if ((f.shadowBlur as number) > 0) {
        expect(f.shadowColor).toBe("rgba(0,0,0,0.6)");
      }
    }
  });

  it("shadow-hard-pink", async () => {
    const { calls } = await record("shadow-hard-pink" as CoverStyle);
    const fills = calls.filter((c) => c.kind === "fill");
    expect(fills.some((c) => c.fillStyle === "#ec4899")).toBe(true);
    const last = fills[fills.length - 1];
    expect(last.fillStyle).toBe("#ffffff");
  });

  it("shadow-soft", async () => {
    const { calls } = await record("shadow-soft" as CoverStyle);
    const fills = calls.filter((c) => c.kind === "fill");
    expect(
      fills.some(
        (c) => (c.shadowBlur as number) > 0 && c.shadowColor === "rgba(0,0,0,0.85)",
      ),
    ).toBe(true);
    const last = fills[fills.length - 1];
    expect(last.shadowBlur).toBe(0);
    expect(last.fillStyle).toBe("#ffffff");
  });

  it("3d-red", async () => {
    const { calls } = await record("3d-red" as CoverStyle);
    const fills = calls.filter((c) => c.kind === "fill");
    const reds = fills.filter((c) => c.fillStyle === "#dc2626");
    expect(reds.length).toBeGreaterThanOrEqual(28);
    const last = fills[fills.length - 1];
    expect(last.fillStyle).toBe("#ffffff");
  });

  it("white-no-red-pink", async () => {
    const { calls } = await record("white" as CoverStyle);
    for (const c of calls) {
      expect(c.fillStyle).not.toBe("#dc2626");
      expect(c.fillStyle).not.toBe("#ec4899");
    }
  });
});
