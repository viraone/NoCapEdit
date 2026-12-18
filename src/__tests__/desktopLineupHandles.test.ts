import { describe, expect, it } from "vitest";
import { lineupHandles } from "../../desktop/lib/lineupList.mjs";
import { handlesNote, type HandlesReply } from "@/lib/phone/lineup";

type HandlesResult = Extract<HandlesReply, { ok: true }>;

function header(): string[] {
  return ["NAME", "SET", "INSTAGRAM"];
}

function buildHandles(rows: string[][]): HandlesResult {
  return lineupHandles(rows) as HandlesResult;
}

describe("desktop lineup handles", () => {
  it("keeps plain usernames and reports the rest", () => {
    const result = buildHandles([
      header(),
      ["Viradeth", "5", "@viradeth_xayananh"],
      ["Nobody", "5", "@n/a"],
      ["Donald", "10", "@DonaldRobertComedy"],
      ["Tim Me", "5", "@The talented Tim Me"],
      ["Blank", "5", ""],
      ["Keegan", "5", "keegandompier"],
    ]);
    expect(result.handles).toEqual(["viradeth_xayananh", "DonaldRobertComedy", "keegandompier"]);
    expect(result.skipped).toEqual(["Nobody", "Tim Me"]);
  });

  it("adds a handle that repeats in another case only once", () => {
    const result = buildHandles([
      header(),
      ["Ann", "5", "@Ann"],
      ["Ann again", "5", "@ann"],
    ]);
    expect(result.handles).toEqual(["Ann"]);
  });

  it("skips a handle with a letter outside A-Z and never respells it", () => {
    const result = buildHandles([
      header(),
      ["Bjorn", "5", "@bjørn"],
      ["Ann", "5", "ann"],
    ]);
    expect(result.handles).not.toContain("bjorn");
    expect(result.skipped).toContain("Bjorn");
  });

  it("puts the cell text into skipped when NAME is empty", () => {
    const result = buildHandles([
      header(),
      ["", "5", "@n/a"],
      ["Ann", "5", "ann"],
    ]);
    expect(result.skipped).toEqual(["@n/a"]);
  });

  it("fails when the INSTAGRAM header is missing", () => {
    const result = lineupHandles([["NAME", "SET"], ["Ann", "5"]]);
    expect(result).toEqual({ ok: false, reason: "The sheet has no INSTAGRAM column." });
  });

  it("fails when no usable handle is on the sheet", () => {
    const result = lineupHandles([
      header(),
      ["Ann", "5", "@n/a"],
      ["Bea", "5", "@The talented Tim Me"],
    ]);
    expect(result).toEqual({ ok: false, reason: "The sheet has no Instagram names on it." });
  });
});

describe("handlesNote", () => {
  it("says how many names were taken, with no left-out line", () => {
    const note = handlesNote({ ok: true, handles: ["ann", "bea"], skipped: [] });
    expect(note).toContain("2 Instagram names from the sheet.");
    expect(note).not.toContain("left out");
  });

  it("lists the names that were left out", () => {
    const note = handlesNote({ ok: true, handles: ["ann"], skipped: ["Nobody"] });
    expect(note).toContain("Not clearly a username, so left out: Nobody.");
  });
});
