import { describe, it, expect } from "vitest";
import { applyTokenEdits, findTokenEdits } from "@/lib/captions/fixEverywhere";
import { clockEdits, NOT_A_TIME_AFTER } from "@/lib/captions/clockTimes";

const run = (tokens: string[], from: string, to: string, exact?: boolean) =>
  applyTokenEdits(tokens, findTokenEdits(tokens, { from, to }, exact));

describe("findTokenEdits", () => {
  it("replaces a two-word phrase", () => {
    expect(run(["the", "purified", "air", "filter."], "purified air", "Purrified Air")).toEqual([
      "the",
      "Purrified",
      "Air",
      "filter.",
    ]);
  });

  it("handles the doubled word", () => {
    expect(run(["purified", "air", "filter"], "purified", "Purrified Air")).toEqual([
      "Purrified",
      "Air",
      "filter",
    ]);
    expect(
      findTokenEdits(["a", "purified", "air", "filter"], { from: "purified", to: "Purrified Air" })
    ).toEqual([{ at: 1, count: 2, put: ["Purrified", "Air"] }]);
  });

  it("works with no following air", () => {
    expect(run(["so", "purified,", "then"], "purified", "Purrified Air")).toEqual([
      "so",
      "Purrified",
      "Air,",
      "then",
    ]);
  });

  it("ignores capitals in exact mode", () => {
    expect(run(["PURIFIED", "AIR"], "purified air", "Purrified Air", true)).toEqual([
      "Purrified",
      "Air",
    ]);
  });

  it("matches whole words only", () => {
    expect(run(["unpurified", "airs"], "purified air", "Purrified Air")).toEqual([
      "unpurified",
      "airs",
    ]);
    expect(
      findTokenEdits(["unpurified", "airs"], { from: "purified air", to: "Purrified Air" })
    ).toEqual([]);
  });

  it("does not edit when already right", () => {
    expect(
      findTokenEdits(["Purrified", "Air"], { from: "purified", to: "Purrified Air" })
    ).toEqual([]);
    expect(findTokenEdits(["NoCap"], { from: "nocap", to: "NoCap" }, true)).toEqual([]);
  });

  it("handles a number with a point split in two tokens", () => {
    expect(run(["at", "1", ".47."], "1.47", "1:47")).toEqual(["at", "1:47."]);
  });

  it("handles a number with a point in one token", () => {
    expect(run(["at", "1.57"], "1.57", "1:57")).toEqual(["at", "1:57"]);
  });

  it("the number rule needs the point", () => {
    expect(run(["1", "47"], "1.47", "1:47")).toEqual(["1", "47"]);
  });

  it("exact keeps the user's capitals", () => {
    expect(run(["Iphone"], "iphone", "iPhone", true)).toEqual(["iPhone"]);
    expect(run(["Iphone"], "iphone", "iPhone")).toEqual(["IPhone"]);
  });

  it("handles a longer tail", () => {
    expect(run(["new", "york", "city", "is"], "new york", "New York City", true)).toEqual([
      "New",
      "York",
      "City",
      "is",
    ]);
    expect(run(["new", "york", "is"], "new york", "New York City", true)).toEqual([
      "New",
      "York",
      "City",
      "is",
    ]);
  });

  it("replaces twice in one list", () => {
    expect(
      run(["purified", "air", "and", "purified", "air"], "purified air", "Purrified Air")
    ).toEqual(["Purrified", "Air", "and", "Purrified", "Air"]);
  });

  it("does not change its input", () => {
    const t = ["purified", "air"];
    findTokenEdits(t, { from: "purified air", to: "Purrified Air" });
    expect(t).toEqual(["purified", "air"]);
  });

  it("empty from or to gives no edits", () => {
    expect(findTokenEdits(["a"], { from: "  ", to: "b" })).toEqual([]);
    expect(findTokenEdits(["a"], { from: "a", to: "" })).toEqual([]);
  });
});

describe("clockEdits", () => {
  it("finds a split time", () => {
    expect(clockEdits(["0", "ppm", "at", "1", ".57."])).toEqual([
      { at: 3, count: 2, put: ["1:57."] },
    ]);
  });

  it("finds a single-token time", () => {
    expect(clockEdits(["at", "1.47", "the", "meter"])).toEqual([
      { at: 1, count: 1, put: ["1:47"] },
    ]);
  });

  it("keeps surrounding punctuation", () => {
    expect(clockEdits(["(1", ".47)"])).toEqual([{ at: 0, count: 2, put: ["(1:47)"] }]);
  });

  it("ignores 8.25", () => {
    expect(clockEdits(["8.25", "ppm"])).toEqual([]);
  });

  it("ignores a split 2.25", () => {
    expect(clockEdits(["2", ".25", "ppm."])).toEqual([]);
  });

  it("ignores a dollar amount", () => {
    expect(clockEdits(["$1.47"])).toEqual([]);
  });

  it("ignores 1.75", () => {
    expect(clockEdits(["1.75"])).toEqual([]);
  });

  it("ignores a split 2.2", () => {
    expect(clockEdits(["2", ".2"])).toEqual([]);
  });

  it("ignores a percent", () => {
    expect(clockEdits(["1.47%"])).toEqual([]);
  });

  it("finds a two-digit minute time", () => {
    expect(clockEdits(["version", "12.30", "now"])).toEqual([
      { at: 1, count: 1, put: ["12:30"] },
    ]);
  });

  it("ignores 123.45", () => {
    expect(clockEdits(["123.45"])).toEqual([]);
  });

  it("finds two in one list", () => {
    expect(clockEdits(["1", ".47", "and", "1", ".57"])).toEqual([
      { at: 0, count: 2, put: ["1:47"] },
      { at: 3, count: 2, put: ["1:57"] },
    ]);
  });

  it("NOT_A_TIME_AFTER contains ppm and percent", () => {
    expect(NOT_A_TIME_AFTER).toContain("ppm");
    expect(NOT_A_TIME_AFTER).toContain("percent");
  });
});
