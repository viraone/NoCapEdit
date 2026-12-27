import { describe, expect, it } from "vitest";
import { readyCheck, readySummary } from "@/lib/coach/readyCheck";

const baseInput = {
  duration: 30,
  width: 1080,
  height: 1920,
  music: null,
  captionPercent: 80,
  hidden: [],
  watermarks: "",
};

describe("readyCheck", () => {
  it("returns six ids in order with all ok for base input", () => {
    const items = readyCheck(baseInput);
    expect(items.map((i) => i.id)).toEqual([
      "music",
      "watermark",
      "length",
      "shape",
      "captions",
      "hidden",
    ]);
    expect(items.every((i) => i.level === "ok")).toBe(true);
    expect(readySummary(items)).toBe("Ready to post");
  });

  it("music set -> warn containing its name", () => {
    const items = readyCheck({ ...baseInput, music: "Song Name" });
    const music = items.find((i) => i.id === "music");
    expect(music?.level).toBe("warn");
    expect(music?.text).toContain("Song Name");
  });

  it("watermarks null -> look and summary 'Nothing to fix, 1 to look at'", () => {
    const items = readyCheck({ ...baseInput, watermarks: null });
    const watermark = items.find((i) => i.id === "watermark");
    expect(watermark?.level).toBe("look");
    expect(readySummary(items)).toBe("Nothing to fix, 1 to look at");
  });

  it("watermarks 'TikTok logo' -> warn", () => {
    const items = readyCheck({ ...baseInput, watermarks: "TikTok logo" });
    const watermark = items.find((i) => i.id === "watermark");
    expect(watermark?.level).toBe("warn");
  });

  it("length 2 -> warn", () => {
    const items = readyCheck({ ...baseInput, duration: 2 });
    const length = items.find((i) => i.id === "length");
    expect(length?.level).toBe("warn");
  });

  it("length 100 -> look", () => {
    const items = readyCheck({ ...baseInput, duration: 100 });
    const length = items.find((i) => i.id === "length");
    expect(length?.level).toBe("look");
  });

  it("length 200 -> warn", () => {
    const items = readyCheck({ ...baseInput, duration: 200 });
    const length = items.find((i) => i.id === "length");
    expect(length?.level).toBe("warn");
  });

  it("1920x1080 shape -> warn", () => {
    const items = readyCheck({ ...baseInput, width: 1920, height: 1080 });
    const shape = items.find((i) => i.id === "shape");
    expect(shape?.level).toBe("warn");
  });

  it("captionPercent null -> warn", () => {
    const items = readyCheck({ ...baseInput, captionPercent: null });
    const captions = items.find((i) => i.id === "captions");
    expect(captions?.level).toBe("warn");
  });

  it("captionPercent 20 -> look", () => {
    const items = readyCheck({ ...baseInput, captionPercent: 20 });
    const captions = items.find((i) => i.id === "captions");
    expect(captions?.level).toBe("look");
  });

  it("two hidden sentences -> warn ending ' (and 1 more)'", () => {
    const items = readyCheck({ ...baseInput, hidden: ["First sentence", "Second sentence"] });
    const hidden = items.find((i) => i.id === "hidden");
    expect(hidden?.level).toBe("warn");
    expect(hidden?.text).toBe("First sentence (and 1 more)");
  });

  it("summary '1 thing to fix'", () => {
    const items = readyCheck({ ...baseInput, music: "Song" });
    expect(readySummary(items)).toBe("1 thing to fix");
  });

  it("summary '2 things to fix'", () => {
    const items = readyCheck({ ...baseInput, music: "Song", watermarks: "TikTok logo" });
    expect(readySummary(items)).toBe("2 things to fix");
  });

  it("captionPercent null, burnedCaptions true -> ok", () => {
    const items = readyCheck({ ...baseInput, captionPercent: null, burnedCaptions: true });
    const captions = items.find((i) => i.id === "captions");
    expect(captions?.level).toBe("ok");
    expect(captions?.text).toBe("Burned-in captions seen on the video.");
  });

  it("tiktok true, duration 42 -> length look", () => {
    const items = readyCheck({ ...baseInput, tiktok: true, duration: 42 });
    const length = items.find((i) => i.id === "length");
    expect(length?.level).toBe("look");
  });

  it("tiktok true, duration 75 -> length warn", () => {
    const items = readyCheck({ ...baseInput, tiktok: true, duration: 75 });
    const length = items.find((i) => i.id === "length");
    expect(length?.level).toBe("warn");
  });
});
