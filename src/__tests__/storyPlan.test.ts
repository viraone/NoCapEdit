import { describe, expect, it } from "vitest";
import { partOf, scenesIn, storyPlan } from "@/lib/coach/storyPlan";
import type { Scene } from "@/lib/coach/watchVideo";

const S: Scene[] = [
  { time: 0.5, shows: "Woman talking to camera with air purifier behind her", tags: ["face", "product_still"] },
  { time: 27.3, shows: "Hands holding white air purifier unit on table", tags: ["product_in_use"] },
  { time: 40.6, shows: "Hands holding dirty black filter cartridge", tags: ["filter", "product_in_use"] },
  { time: 80.8, shows: "Woman talking to camera with air purifier behind her", tags: ["face", "product_still"] },
  { time: 120.9, shows: "Phone showing decibel meter next to running purifier", tags: ["product_in_use"] },
  { time: 154.4, shows: "Woman talking with price overlay $139.99", tags: ["face", "words"] },
  { time: 167.8, shows: "Orange cat sleeping on cat tree", tags: ["cat"] },
];

describe("partOf", () => {
  it("maps known labels to parts", () => {
    expect(partOf("Opening")).toBe("opening");
    expect(partOf(" why ")).toBe("why");
    expect(partOf("PROOF")).toBe("proof");
    expect(partOf("Ending")).toBe("ending");
    expect(partOf("Worry")).toBe("worry");
  });
  it("returns null for unknown or undefined labels", () => {
    expect(partOf("Noise test")).toBeNull();
    expect(partOf(undefined)).toBeNull();
  });
});

describe("scenesIn", () => {
  it("returns scenes within range sorted by time", () => {
    expect(scenesIn(S, 26, 45)).toEqual([S[1], S[2]]);
  });
  it("returns [] when no scene is in range or within 8s of midpoint", () => {
    expect(scenesIn(S, 60, 62)).toEqual([]);
  });
  it("returns nearest scene when within 8s of midpoint", () => {
    expect(scenesIn(S, 84, 86)).toEqual([S[3]]);
  });
});

describe("storyPlan", () => {
  it("A: builds rows, checks, and missing parts correctly", () => {
    const a = storyPlan(
      [
        { start: 0, end: 6, label: "Opening" },
        { start: 78, end: 84, label: "Proof" },
        { start: 118, end: 124, label: "Worry" },
      ],
      S,
    );
    expect(a!.rows[0]).toEqual({
      part: "opening",
      shows: "Woman talking to camera with air purifier behind her",
      tags: ["face", "product_still"],
    });
    expect(a!.rows[2].part).toBe("worry");
    expect(a!.rows[2].tags).toEqual(["product_in_use"]);
    expect(a!.checks).toEqual([
      {
        id: "opens",
        ok: false,
        note: "Opens on a weaker picture (woman talking to camera with air purifier behind her). The product is first handled at 0:27.",
      },
      {
        id: "filter",
        ok: false,
        note: "The filter is on screen at 0:40, but not in these pieces.",
      },
      {
        id: "ends",
        ok: false,
        note: "Ends on a downside. End on the result or the verdict.",
      },
    ]);
    expect(a!.missing).toEqual(["why", "ending"]);
  });

  it("B: passes checks and has no missing parts", () => {
    const b = storyPlan(
      [
        { start: 26, end: 30, label: "Opening" },
        { start: 38, end: 44, label: "Why" },
        { start: 78, end: 84, label: "Proof" },
        { start: 150, end: 158, label: "Ending" },
      ],
      S,
    );
    expect(b!.checks).toEqual([
      { id: "opens", ok: true, note: "Opens on the product doing something." },
      { id: "filter", ok: true, note: "Shows the filter." },
      {
        id: "ends",
        ok: true,
        note: "Ends on someone talking. A cat is on screen at 2:47 if you want to end on it.",
      },
      {
        id: "price",
        ok: false,
        note: "A price is on screen at 2:34. The brief says no prices in videos.",
      },
    ]);
    expect(b!.missing).toEqual([]);
  });

  it("C: null parts for unknown labels and no missing parts", () => {
    const c = storyPlan(
      [
        { start: 0, end: 6, label: "Surprise" },
        { start: 118, end: 124, label: "Noise test" },
      ],
      S,
    );
    expect(c!.rows.every((r) => r.part === null)).toBe(true);
    expect(c!.missing).toEqual([]);
  });

  it("D: ends on a cat check", () => {
    const d = storyPlan([{ start: 26, end: 30 }, { start: 165, end: 170 }], S);
    const endsCheck = d!.checks.find((c) => c.id === "ends");
    expect(endsCheck).toEqual({ id: "ends", ok: true, note: "Ends on a cat." });
  });

  it("E: returns null for invalid inputs", () => {
    expect(storyPlan([{ start: 0, end: 6 }], undefined)).toBeNull();
    expect(storyPlan([{ start: 0, end: 6 }], [])).toBeNull();
    expect(storyPlan([], S)).toBeNull();
  });

  it("F: handles missing picture for opening", () => {
    const f = storyPlan([{ start: 60, end: 62 }, { start: 78, end: 84 }], S);
    expect(f!.rows[0]).toEqual({ part: null, shows: "", tags: [] });
    const opensCheck = f!.checks.find((c) => c.id === "opens");
    expect(opensCheck!.note.startsWith("The coach saw no picture for the opening.")).toBe(true);
  });

  it("G: no product in use anywhere", () => {
    const g = storyPlan([{ start: 0, end: 6 }], [S[0], S[6]]);
    const opensCheck = g!.checks.find((c) => c.id === "opens");
    expect(opensCheck!.ok).toBe(false);
    expect(opensCheck!.note.endsWith("The video never shows the product being handled.")).toBe(true);
    expect(g!.checks.find((c) => c.id === "filter")).toBeUndefined();
  });
});
