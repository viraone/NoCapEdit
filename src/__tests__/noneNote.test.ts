import { describe, it, expect } from "vitest";
import { noneNote } from "@/lib/coach/noneNote";

describe("noneNote", () => {
  const pieces = [
    { start: 0, end: 5 },
    { start: 6, end: 10 },
  ];
  const names = ["Opening", "Ending"];

  it("returns 'No other choice was found.' when judged is undefined", () => {
    const result = noneNote("Opening", 0, undefined, pieces, names);
    expect(result).toBe("No other choice was found.");
  });

  it("returns 'This video has no line that ...' when judged is empty", () => {
    const result = noneNote("Opening", 0, [], pieces, names);
    expect(result).toBe("This video has no line that works as an Opening.");
  });

  it("returns 'A line for this is already in your ...' when a judged line overlaps another piece", () => {
    const judged = [
      { start: 6.5, end: 9.5, words: "This purifier eliminates the odor." },
    ];
    const result = noneNote("Opening", 0, judged, pieces, names);
    expect(result).toBe("A line for this is already in your Ending: “This purifier eliminates the odor.”");
  });

  it("returns 'No other line in this video ...' when no judged line overlaps another piece", () => {
    const judged = [
      { start: 0.5, end: 4.5, words: "Test words" },
    ];
    const result = noneNote("Opening", 0, judged, pieces, names);
    expect(result).toBe("No other line in this video works as an Opening.");
  });

  it("drops lines that break rules for the part", () => {
    const judged = [
      { start: 6.5, end: 9.5, words: "So I am a big fan." },
    ];
    const result = noneNote("Opening", 0, judged, pieces, names);
    expect(result).toBe("No other line in this video works as an Opening.");
  });

  it("keeps lines that satisfy the part rules", () => {
    const judged = [
      { start: 6.5, end: 9.5, words: "This purifier eliminates the odor." },
    ];
    const result = noneNote("Opening", 0, judged, pieces, names);
    expect(result).toBe("A line for this is already in your Ending: “This purifier eliminates the odor.”");
  });
});
