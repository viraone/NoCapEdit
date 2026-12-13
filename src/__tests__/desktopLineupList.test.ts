import { describe, expect, it } from "vitest";
import { parseCsv, lineupCaption } from "../../desktop/lib/lineupList.mjs";
import { ALWAYS_TAGGED_TEXT, lineupNote, withAlwaysTagged, type LineupReply } from "@/lib/phone/lineup";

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
    expect(withAlwaysTagged("@someone DinoDadComedy")).toBe("@someone DinoDadComedy @seattlegrungecomedy @nickrcody ");
  });

  it("starts the Tag people box ready for the next name", () => {
    expect(ALWAYS_TAGGED_TEXT).toBe("@dinodadcomedy @seattlegrungecomedy @nickrcody ");
  });

  const read = (rows: string[][]) => lineupCaption([header(), ...rows], { now: 0, random: () => 0 }) as Extract<LineupReply, { ok: true }>;

  it("spells names the phone can type, without a warning", () => {
    const result = read([["Søren Łukasz", "5", ""], ["D’Angelo Núñez", "5", ""], ["Groß 🎤", "5", ""]]);
    expect(result.caption).toContain("Host: Soren Lukasz\nD'Angelo Nunez\nGross\n");
    expect(result.changed).toEqual([]);
  });

  it("never drops a name silently, or moves the Host up", () => {
    const result = read([["김민지", "5", ""], ["Bea Two", "10", "bea"], ["Дима", "5", "dima"], ["Min 민지", "15", ""]]);
    expect(result.caption).not.toContain("Host:");
    expect(result.caption).toContain("Feature: Bea Two @bea\n@dima\nHeadliner: Min\n");
    expect(result.changed).toEqual([{ sheet: "김민지", caption: "" }, { sheet: "Дима", caption: "@dima" }, { sheet: "Min 민지", caption: "Min" }]);
    expect(lineupNote(result)).toContain("LEFT OUT of the caption");
    expect(lineupNote(result)).toContain("Дима → @dima");
  });

  it("never mentions a respelled Instagram name, which would be somebody else", () => {
    const result = read([["Ann", "5", "@sørenk"], ["Bea", "5", "jöhn"], ["Cid", "5", "cid_3 🎤"]]);
    expect(result.caption).toContain("Host: Ann\nBea\nCid @cid_3\n");
    expect(result.noHandle).toEqual(["Ann", "Bea"]);
  });
});
