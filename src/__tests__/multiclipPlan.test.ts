import { describe, it, expect } from "vitest";
import { planRows, fixList, nextShowTips, type PlanInput } from "@/lib/multiclip/plan";
import type { SoundReport } from "@/lib/multiclip/types";
import type { PictureResult } from "@/lib/multiclip/readPicture";

function makeReport(): SoundReport {
  return {
    recordings: [
      { clipIds: ["clip1"], voiceDb: -30, quietDb: -40, cleanDb: 10, laughDb: -10, peak: 0.5, strip: [] },
      { clipIds: ["clip2"], voiceDb: -20, quietDb: -30, cleanDb: 20, laughDb: -5, peak: 0.99, strip: [] },
      { clipIds: ["clip3"], voiceDb: -25, quietDb: -35, cleanDb: 15, laughDb: -2, peak: 0.8, strip: [] },
    ],
    words: 0,
    laughs: 2,
    quieterDb: -35,
    start: 0,
    end: 100,
    moments: [],
    longest: null,
    best: null,
    quietest: null,
  };
}

function makePictures(): PictureResult[] {
  return [
    { picture: { id: "clip1", width: 1920, height: 1080, light: 100, performer: { x: 0.5, top: 0.2, height: 0.55, wholeBody: true, frame: 0 } }, face: "", frame: "", hdr: false, fps: 30 },
    { picture: { id: "clip2", width: 1920, height: 1080, light: 80, performer: { x: 0.5, top: 0.3, height: 0.6, wholeBody: false, frame: 0 } }, face: "", frame: "", hdr: true, fps: 30 },
    { picture: { id: "clip3", width: 1920, height: 1080, light: 90, performer: { x: 0.5, top: 0.4, height: 0.3, wholeBody: false, frame: 0 } }, face: "", frame: "", hdr: false, fps: 24 },
    { picture: { id: "clip4", width: 1920, height: 1080, light: 95, performer: { x: 0.5, top: 0.2, height: 0.5, wholeBody: true, frame: 0 } }, face: "", frame: "", hdr: false, fps: 30 },
    { picture: { id: "clip5", width: 1920, height: 1080, light: 85, performer: null }, face: "", frame: "", hdr: false, fps: 30 },
  ];
}

function makeInput(): PlanInput {
  return {
    report: makeReport(),
    pictures: makePictures(),
    names: {
      clip1: "Front",
      clip2: "Side",
      clip3: "Back",
      clip4: "Wide",
      clip5: "Room",
    },
  };
}

describe("planRows", () => {
  it("returns expected rows", () => {
    const input = makeInput();
    const rows = planRows(input);
    expect(rows.length).toBeGreaterThanOrEqual(4);
    expect(rows[0]).toEqual({ label: "Length", value: "Your whole set", note: "nothing is cut" });
    expect(rows[1]).toEqual({ label: "Words", value: "Front", note: "cleanest voice" });
    expect(rows[2].label).toBe("Laughs");
    expect(rows[2].value).toBe("Back");
    expect(rows[2].note).toBe("fullest crowd, mixed under");
  });
});

describe("fixList", () => {
  it("returns expected fixes", () => {
    const input = makeInput();
    const fixes = fixList(input);
    expect(fixes.length).toBeGreaterThan(0);
    expect(fixes.some((f) => f.includes("Turn the Front sound up"))).toBe(true);
    expect(fixes.some((f) => f.includes("Mix the Back sound under"))).toBe(true);
    expect(fixes.some((f) => f.includes("Side was filmed in HDR"))).toBe(true);
  });
});

describe("nextShowTips", () => {
  it("returns at most 4 tips", () => {
    const input = makeInput();
    const tips = nextShowTips(input);
    expect(tips.length).toBeLessThanOrEqual(4);
    expect(tips.length).toBeGreaterThan(0);
  });
});
