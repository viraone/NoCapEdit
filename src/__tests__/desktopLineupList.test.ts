import { describe, expect, it } from "vitest";
import { parseCsv, lineupCaption } from "../../desktop/lib/lineupList.mjs";
import { withAlwaysTagged } from "@/lib/phone/lineup";

type CaptionResult = { ok: boolean; caption: string; noHandle: string[]; feature: string | null };

function buildCaption(rows: string[][]): CaptionResult {
  return lineupCaption(rows, { now: 0, random: () => 0 }) as CaptionResult;
}

function header(): string[] {
  return ["NAME", "SET", "INSTAGRAM"];
}

describe("desktop lineup list", () => {
  it("parses quoted cells with commas and doubled quotes", () => {
    expect(parseCsv('a,"b, ""c""",\r\nd,e,f')).toEqual([["a", 'b, "c"', ""], ["d", "e", "f"]]);
  });

  it("labels the host, the only feature, and the only headliner", () => {
    const result = buildCaption([
      header(),
      ["Ann One", "5", "ann"],
      ["Bea Two", "10", "bea"],
      ["Cid Three", "15", "cid"],
    ]);
    expect(result.caption).toContain("Host: Ann One @ann");
    expect(result.caption).toContain("Feature: Bea Two");
    expect(result.caption).toContain("Headliner: Cid Three");
  });

  it("leaves unclear Instagram values out of the mentions", () => {
    const result = buildCaption([
      header(),
      ["Ann One", "5", "@n/a"],
      ["Bea Two", "5", ""],
      ["Cid Three", "5", "a@b.com"],
    ]);
    expect(result.caption).toContain("Ann One");
    expect(result.caption).toContain("Bea Two");
    expect(result.caption).toContain("Cid Three");
    expect(result.caption).not.toContain("a@b.com");
    expect(result.caption).not.toMatch(/(Ann One|Bea Two|Cid Three) @/);
    expect(result.noHandle).toContain("Ann One");
    expect(result.noHandle).toContain("Bea Two");
    expect(result.noHandle).toContain("Cid Three");
  });

  it("fails when the INSTAGRAM header is missing", () => {
    const result = buildCaption([["NAME", "SET"], ["Ann One", "5"]]);
    expect(result.ok).toBe(false);
  });

  it("appends the always-tagged accounts", () => {
    expect(withAlwaysTagged("@someone DinoDadComedy")).toBe("@someone DinoDadComedy @seattlegrungecomedy @nickrcody");
  });
});
