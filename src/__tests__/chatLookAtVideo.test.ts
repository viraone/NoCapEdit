import { describe, it, expect } from "vitest";
import {
  asksToLook,
  sheetTimes,
  timeLabel,
  sheetLayout,
} from "@/lib/chat/lookAtVideo";

describe("asksToLook", () => {
  it("returns true for look/watch/see/describe asks", () => {
    expect(asksToLook("look at the video")).toBe(true);
    expect(asksToLook("look at my clip")).toBe(true);
    expect(asksToLook("watch the video")).toBe(true);
    expect(asksToLook("can you see the video")).toBe(true);
    expect(asksToLook("can you see it")).toBe(true);
    expect(asksToLook("what's in the video")).toBe(true);
    expect(asksToLook("what is on screen")).toBe(true);
    expect(asksToLook("what do you see")).toBe(true);
    expect(asksToLook("what can you see")).toBe(true);
    expect(asksToLook("describe the video")).toBe(true);
    expect(asksToLook("describe the picture")).toBe(true);
    expect(asksToLook("describe what happens")).toBe(true);
    expect(asksToLook("where does the cat show up")).toBe(true);
    expect(asksToLook("where does the cat appear")).toBe(true);
    expect(asksToLook("when is the product on screen")).toBe(true);
    expect(asksToLook("when is the product visible")).toBe(true);
    expect(asksToLook("when is the product shown")).toBe(true);
    expect(asksToLook("find the shot where you can see the dog")).toBe(true);
    expect(asksToLook("find the part where you can see the dog")).toBe(true);
    expect(asksToLook("which part shows the dog")).toBe(true);
    expect(asksToLook("is my face visible")).toBe(true);
  });

  it("returns false for ordinary editing asks", () => {
    expect(asksToLook("cut the part where she talks about the price")).toBe(false);
    expect(asksToLook("make the captions bigger")).toBe(false);
    expect(asksToLook("show the whole picture with bars")).toBe(false);
    expect(asksToLook("zoom out so I can see the whole picture")).toBe(false);
    expect(asksToLook("put the words on screen")).toBe(false);
    expect(asksToLook("add a picture")).toBe(false);
    expect(asksToLook("what is this video about?")).toBe(false);
    expect(asksToLook("when does she say the price?")).toBe(false);
  });
});

describe("sheetTimes", () => {
  it("spreads times evenly inside the video", () => {
    expect(sheetTimes(18, 9)).toEqual([1, 3, 5, 7, 9, 11, 13, 15, 17]);
  });

  it("returns empty for non-positive duration", () => {
    expect(sheetTimes(0, 9)).toEqual([]);
  });
});

describe("timeLabel", () => {
  it("formats seconds as m:ss", () => {
    expect(timeLabel(7.4)).toBe("0:07");
    expect(timeLabel(65)).toBe("1:05");
  });
});

describe("sheetLayout", () => {
  it("lays out 9 frames in 3 columns within maxSide", () => {
    const layout = sheetLayout(9, 288, 512, 1568);
    expect(layout.width).toBeLessThanOrEqual(1568);
    expect(layout.height).toBeLessThanOrEqual(1568);
    expect(layout.spots.length).toBe(9);
    expect(layout.spots[3].x).toBe(0);
    expect(layout.spots[3].y).toBe(layout.cell.h);
  });
});
