import { describe, expect, it } from "vitest";
import type { VideoProject } from "@/lib/models/project";
import { cutsPromise, fixTargetTime, openingKey, promiseFacts } from "@/lib/coach/promise";

describe("openingKey", () => {
  it("returns empty when there are no clips", () => {
    const project = { clips: [] } as unknown as VideoProject;
    expect(openingKey(project)).toBe("");
  });

  it("uses the first clip's asset id and inPoint to 2 decimals", () => {
    const project = { clips: [{ assetId: "a1", inPoint: 29.4 }, { assetId: "a2", inPoint: 0 }] } as unknown as VideoProject;
    expect(openingKey(project)).toBe("a1:29.40");
  });
});

describe("cutsPromise", () => {
  it("is false when line is null", () => {
    expect(cutsPromise(10, null)).toBe(false);
  });

  it("is false within the 0.3s grace", () => {
    expect(cutsPromise(5.3, { start: 5 })).toBe(false);
  });

  it("is true past the grace", () => {
    expect(cutsPromise(5.4, { start: 5 })).toBe(true);
  });
});

describe("fixTargetTime", () => {
  it("parses m:ss.s", () => {
    expect(fixTargetTime("cut at 0:29.4 please")).toBe(29.4);
  });

  it("parses m:ss", () => {
    expect(fixTargetTime("start 1:05")).toBe(65);
  });

  it("returns null when no time", () => {
    expect(fixTargetTime("no time here")).toBeNull();
  });
});

describe("promiseFacts", () => {
  it("is empty when no promise and no opening", () => {
    expect(promiseFacts("   ", false)).toBe("");
  });

  it("includes the promise line when set", () => {
    const out = promiseFacts("a joke", false);
    expect(out.startsWith("\n")).toBe(true);
    expect(out).toContain('promise (what it is about): "a joke"');
  });

  it("includes the opening line when set", () => {
    const out = promiseFacts(undefined, true);
    expect(out).toBe("\nThe opening has been chosen. Do not suggest trimming, cutting or moving the start of the video.");
  });
});
