import { describe, expect, it } from "vitest";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import type { TikTokFacts } from "@/lib/coach/tiktokChecks";
import { hookVerdict, measureLines } from "@/lib/coach/hookVerdict";
import { hookCheckDetails } from "@/lib/coach/hookDetail";
import { openingTrack } from "@/lib/coach/hookSummary";

const base: HookMeasures = {
  stillSeconds: 0,
  cutsInFirst3: 2,
  hasCaptions: true,
  firstWordAt: 0.5,
  firstTextAt: 0.2,
  openingText: "hello",
  laughsChecked: false,
  firstLaughAt: null,
  facesChecked: false,
  firstFaceAt: null,
  firstSmallFaceAt: null,
  openingLoudness: 100,
  openingSpeech: "hello",
  firstOverlayAt: 0.2,
  firstLoudAt: 0.1,
};

describe("tiktok mode", () => {
  it("omits face and laugh outputs when tiktok is true", () => {
    const m: HookMeasures = { ...base, tiktok: true };
    const outputs = [
      hookVerdict(m),
      measureLines(m),
      hookCheckDetails(m),
      openingTrack(m, 0),
    ];
    for (const out of outputs) {
      const s = JSON.stringify(out).toLowerCase();
      expect(s).not.toContain("face");
      expect(s).not.toContain("laugh");
    }
  });

  it("mentions a face when tiktok is not set", () => {
    const m: HookMeasures = { ...base };
    const outputs = [
      hookVerdict(m),
      measureLines(m),
      hookCheckDetails(m),
      openingTrack(m, 0),
    ];
    const all = outputs.map(o => JSON.stringify(o).toLowerCase()).join(" ");
    expect(all).toContain("face");
  });

  it("produces verdicts for tiktok with captions and late first word/text", () => {
    const m: HookMeasures = { ...base, tiktok: true, hasCaptions: true, firstWordAt: 2.0, firstTextAt: 2.0, openingLoudness: null };
    const v = hookVerdict(m);
    expect(v.good.length).toBe(2);
    expect(v.bad.length).toBe(0);
  });

  it("produces non-empty bad without face or laugh mentions for tiktok with no captions", () => {
    const m: HookMeasures = { ...base, tiktok: true, hasCaptions: false, firstWordAt: null, firstTextAt: null };
    const v = hookVerdict(m);
    expect(v.bad.length).toBeGreaterThan(0);
    const s = JSON.stringify(v).toLowerCase();
    expect(s).not.toContain("face");
    expect(s).not.toContain("laugh");
  });

  it("includes still picture warning for tiktok when stillSeconds > 1.5", () => {
    const m: HookMeasures = { ...base, tiktok: true, stillSeconds: 3 };
    const v = hookVerdict(m);
    expect(v.bad.some(line => line.includes("still picture"))).toBe(true);
  });

  it("returns 9 checks and weak verdict with black opening for tiktokFacts", () => {
    const facts: TikTokFacts = {
      duration: 15,
      musicTrack: false,
      textLines: ["hello"],
      stillTimes: [0, 4],
      blackTimes: [0],
      cardTimes: [],
      cutTimes: [],
      coveredTimes: [],
      outsideBox: [],
    };
    const m: HookMeasures = { ...base, tiktok: true, tiktokFacts: facts };
    const details = hookCheckDetails(m);
    expect(details.length).toBe(9);
    const v = hookVerdict(m);
    expect(v.level).toBe("weak");
    expect(v.bad.some(line => line.includes("Black screen or logo until 4.0s"))).toBe(true);
  });
});
