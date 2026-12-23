import { describe, expect, it } from "vitest";
import { shiftForEarlierCuts, settleKeepTime } from "@/lib/chat/oneClock";

describe("shiftForEarlierCuts", () => {
  it("shifts a range after one earlier cut", () => {
    const earlier = [{ from: 0, to: 50 }];
    const ranges = [{ from: 56, to: 106 }];
    expect(shiftForEarlierCuts(ranges, earlier)).toEqual([{ from: 6, to: 56 }]);
  });

  it("shifts a range after two earlier cuts", () => {
    const earlier = [
      { from: 0, to: 50 },
      { from: 56, to: 106 },
    ];
    const ranges = [{ from: 112, to: 203 }];
    expect(shiftForEarlierCuts(ranges, earlier)).toEqual([{ from: 12, to: 103 }]);
  });

  it("returns ranges unchanged when there are no earlier cuts", () => {
    const ranges = [
      { from: 10, to: 20 },
      { from: 30, to: 40 },
    ];
    expect(shiftForEarlierCuts(ranges, [])).toEqual(ranges);
  });

  it("clamps a range that starts before the cut", () => {
    const earlier = [{ from: 10, to: 20 }];
    const ranges = [{ from: 5, to: 15 }];
    expect(shiftForEarlierCuts(ranges, earlier)).toEqual([{ from: 5, to: 10 }]);
  });

  it("drops a range entirely inside the cut", () => {
    const earlier = [{ from: 10, to: 20 }];
    const ranges = [{ from: 12, to: 18 }];
    expect(shiftForEarlierCuts(ranges, earlier)).toEqual([]);
  });

  it("shifts a range that starts inside the cut", () => {
    const earlier = [{ from: 10, to: 20 }];
    const ranges = [{ from: 15, to: 30 }];
    expect(shiftForEarlierCuts(ranges, earlier)).toEqual([{ from: 10, to: 20 }]);
  });

  it("merges unsorted and overlapping earlier cuts", () => {
    const earlier = [
      { from: 56, to: 106 },
      { from: 0, to: 50 },
      { from: 40, to: 50 },
    ];
    const ranges = [{ from: 112, to: 203 }];
    expect(shiftForEarlierCuts(ranges, earlier)).toEqual([{ from: 12, to: 103 }]);
  });

  it("does not mutate its inputs", () => {
    const ranges = [{ from: 56, to: 106 }];
    const earlier = [{ from: 0, to: 50 }];
    const rangesCopy = [{ from: 56, to: 106 }];
    const earlierCopy = [{ from: 0, to: 50 }];
    shiftForEarlierCuts(ranges, earlier);
    expect(ranges).toEqual(rangesCopy);
    expect(earlier).toEqual(earlierCopy);
  });
});

describe("settleKeepTime", () => {
  it("returns raw unchanged when there is no keep_time", () => {
    const raw = [
      { type: "cut_time", from: "0:10", to: "0:20" },
      { type: "cut_fillers" },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toBe(raw);
    expect(result.refused).toEqual([]);
  });

  it("keeps first keep_time and drops other time/length cuts", () => {
    const raw = [
      { type: "make_captions" },
      { type: "keep_time", keep: [] },
      { type: "fit_length", seconds: 36 },
      { type: "cut_fillers" },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([
      { type: "make_captions" },
      { type: "keep_time", keep: [], asked_length: 36 },
      { type: "cut_fillers" },
    ]);
    expect(result.refused).toEqual([]);
  });

  it("keeps only the first keep_time when there are two", () => {
    const raw = [
      { type: "keep_time", keep: [1] },
      { type: "keep_time", keep: [2] },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([{ type: "keep_time", keep: [1] }]);
    expect(result.refused).toEqual([
      "The parts you listed decide what stays, so I left out the other cuts to a time or a length.",
    ]);
  });

  it("keeps null and string items in place", () => {
    const raw = [null, "hello", { type: "keep_time", keep: [] }, { type: "fit_length", seconds: 10 }];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([null, "hello", { type: "keep_time", keep: [], asked_length: 10 }]);
    expect(result.refused).toEqual([]);
  });

  it("adds asked_length from a dropped fit_length", () => {
    const raw = [
      { type: "keep_time", keep: [] },
      { type: "fit_length", seconds: 40 },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([{ type: "keep_time", keep: [], asked_length: 40 }]);
    expect(result.refused).toEqual([]);
  });

  it("adds asked_length when fit_length comes before keep_time", () => {
    const raw = [
      { type: "fit_length", seconds: 40 },
      { type: "keep_time", keep: [] },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([{ type: "keep_time", keep: [], asked_length: 40 }]);
    expect(result.refused).toEqual([]);
  });

  it("leaves existing asked_length untouched", () => {
    const raw = [
      { type: "keep_time", keep: [], asked_length: 35 },
      { type: "fit_length", seconds: 40 },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([{ type: "keep_time", keep: [], asked_length: 35 }]);
    expect(result.refused).toEqual([]);
  });

  it("refuses when cut_start is dropped", () => {
    const raw = [
      { type: "keep_time", keep: [] },
      { type: "cut_start", seconds: 4 },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([{ type: "keep_time", keep: [] }]);
    expect(result.refused).toEqual([
      "The parts you listed decide what stays, so I left out the other cuts to a time or a length.",
    ]);
  });

  it("adds asked_length and refuses when other cuts are dropped", () => {
    const raw = [
      { type: "keep_time", keep: [] },
      { type: "fit_length", seconds: 40 },
      { type: "cut_time", from: "0:30", to: "0:49" },
      { type: "format", shape: "vertical" },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([
      { type: "keep_time", keep: [], asked_length: 40 },
      { type: "format", shape: "vertical" },
    ]);
    expect(result.refused).toEqual([
      "The parts you listed decide what stays, so I left out the other cuts to a time or a length.",
    ]);
  });

  it("refuses when fit_length has no numeric seconds", () => {
    const raw = [
      { type: "keep_time", keep: [] },
      { type: "fit_length" },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([{ type: "keep_time", keep: [] }]);
    expect(result.refused).toEqual([
      "The parts you listed decide what stays, so I left out the other cuts to a time or a length.",
    ]);
  });

  it("settles keep_parts with fit_length and cut_part", () => {
    const raw = [
      { type: "keep_parts", parts: ["a"] },
      { type: "fit_length", seconds: 45 },
      { type: "cut_part", about: "the meter explanation", start_on: "x", end_after: "y" },
      { type: "cut_start", seconds: 4 },
      { type: "caption_size", size: "small" },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([
      { type: "keep_parts", parts: ["a"], asked_length: 45, leave_out: ["the meter explanation"] },
      { type: "caption_size", size: "small" },
    ]);
  });

  it("does not mutate the caller's keep_parts object", () => {
    const keepParts = { type: "keep_parts", parts: ["a"] };
    const raw = [keepParts, { type: "fit_length", seconds: 45 }];
    settleKeepTime(raw);
    expect(keepParts).toEqual({ type: "keep_parts", parts: ["a"] });
  });

  it("drops keep_parts when keep_time is present", () => {
    const raw = [
      { type: "keep_time", keep: [] },
      { type: "keep_parts", parts: ["a"] },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([{ type: "keep_time", keep: [] }]);
  });

  it("keeps existing asked_length on keep_parts when fit_length is dropped", () => {
    const raw = [
      { type: "keep_parts", parts: ["a"], asked_length: 30 },
      { type: "fit_length", seconds: 45 },
    ];
    const result = settleKeepTime(raw);
    expect(result.raw).toEqual([
      { type: "keep_parts", parts: ["a"], asked_length: 30 },
    ]);
  });
});
