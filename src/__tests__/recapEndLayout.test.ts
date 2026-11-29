import { describe, it, expect } from "vitest";
import { clampPlace, parseEndLayout, applyEndLayout } from "@/lib/recap/endLayout";
import type { TextOverlay } from "@/lib/models/project";

describe("endLayout", () => {
  it("clampPlace clamps x, y and size", () => {
    expect(clampPlace({ x: 0, y: 1, size: 0 })).toEqual({ x: 0.08, y: 0.92, size: 0.5 });
    expect(clampPlace({ x: 1, y: 0, size: 3 })).toEqual({ x: 0.92, y: 0.08, size: 2 });
    expect(clampPlace({ x: 0.5, y: 0.5, size: 1 })).toEqual({ x: 0.5, y: 0.5, size: 1 });
  });

  it("clampPlace handles non-finite values", () => {
    expect(clampPlace({ x: NaN, y: Infinity, size: -Infinity })).toEqual({ x: 0.5, y: 0.5, size: 1 });
  });

  it("parseEndLayout keeps only valid entries", () => {
    const valid = {
      headline: { x: 0.5, y: 0.5, size: 1 },
      details: { x: 0.1, y: 0.9, size: 0.8 },
    };
    expect(parseEndLayout(valid)).toEqual(valid);

    expect(parseEndLayout({ headline: { x: 0.5, y: 0.5 } })).toEqual({});
    expect(parseEndLayout({ headline: { x: 0.5, y: 0.5, size: 1 }, other: { x: 0.5, y: 0.5, size: 1 } })).toEqual({ headline: { x: 0.5, y: 0.5, size: 1 } });
    expect(parseEndLayout(null)).toEqual({});
    expect(parseEndLayout("string")).toEqual({});
    expect(parseEndLayout({ headline: "string" })).toEqual({});
  });

  it("applyEndLayout moves and scales overlays without mutating input", () => {
    const overlays: TextOverlay[] = [
      { id: "1", kind: "text", variant: "title", text: "Headline", x: 0.5, y: 0.5, fontSize: 20, fontFamily: "inter", color: "#fff", background: null, bold: true, italic: false, align: "center", opacity: 1, rotation: 0, maxWidth: 1, start: 0, end: 1 },
      { id: "2", kind: "text", variant: "banner", text: "Details", x: 0.5, y: 0.5, fontSize: 10, fontFamily: "inter", color: "#fff", background: null, bold: true, italic: false, align: "center", opacity: 1, rotation: 0, maxWidth: 1, start: 0, end: 1 },
    ];
    const original = overlays.map((o) => ({ ...o }));

    const layout = {
      headline: { x: 0.1, y: 0.2, size: 2 },
      details: { x: 0.9, y: 0.8, size: 0.5 },
    };

    const result = applyEndLayout(overlays, layout);

    expect(result[0].x).toBe(0.1);
    expect(result[0].y).toBe(0.2);
    expect(result[0].fontSize).toBe(40); // 20 * 2

    expect(result[1].x).toBe(0.9);
    expect(result[1].y).toBe(0.8);
    expect(result[1].fontSize).toBe(5); // 10 * 0.5

    // Input unchanged
    expect(overlays).toEqual(original);
  });

  it("applyEndLayout with no layout returns copies", () => {
    const overlays: TextOverlay[] = [
      { id: "1", kind: "text", variant: "title", text: "Headline", x: 0.5, y: 0.5, fontSize: 20, fontFamily: "inter", color: "#fff", background: null, bold: true, italic: false, align: "center", opacity: 1, rotation: 0, maxWidth: 1, start: 0, end: 1 },
    ];
    const result = applyEndLayout(overlays);
    expect(result).not.toBe(overlays);
    expect(result[0]).toEqual(overlays[0]);
  });
});
