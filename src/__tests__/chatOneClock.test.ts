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
      { type: "keep_time", keep: [] },
      { type: "cut_fillers" },
    ]);
    expect(result.refused).toEqual([
      "The parts you listed decide what stays, so I left out the other cuts to a time or a length.",
    ]);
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
    expect(result.raw).toEqual([null, "hello", { type: "keep_time", keep: [] }]);
    expect(result.refused).toEqual([
      "The parts you listed decide what stays, so I left out the other cuts to a time or a length.",
    ]);
  });
});
