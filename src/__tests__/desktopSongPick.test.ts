import { describe, expect, it } from "vitest";
import { byThemAlone, pickTrack, barNames } from "../../desktop/lib/songPick.mjs";
import { baseTrack, sameTrack } from "../../desktop/lib/phone.mjs";

const node = (desc: string) => ({
  text: "",
  desc,
  id: "row",
  cls: "",
  clickable: true,
  x: 540,
  y: 100,
  w: 1080,
  h: 161,
});

const R1 = node("Select track Bring Em Out by T.I.,explicit,3:36");
const R2 = node("Select track Bring Em Out by T.I.,3:37");
const R3 = node("Select track Bring Em Out by T.I., Paul Wall,explicit,4:33");

describe("pickTrack", () => {
  it("picks the clean solo row when others are present", () => {
    const r = pickTrack([R1, R2, R3], "Bring Em Out", "T.I.");
    expect(r.count).toBe(1);
    expect(r.row).toBe(R2);
    expect(r.seen.length).toBe(3);
  });

  it("picks the explicit solo row when no clean one exists", () => {
    const r = pickTrack([R1, R3], "Bring Em Out", "T.I.");
    expect(r.count).toBe(1);
    expect(r.row).toBe(R1);
  });

  it("accepts the version with others when nothing else matches", () => {
    const r = pickTrack([R3], "Bring Em Out", "T.I.");
    expect(r.count).toBe(1);
    expect(r.row).toBe(R3);
  });

  it("returns null when two clean solo rows match", () => {
    const r = pickTrack([R2, node("Select track Bring Em Out by T.I.,3:37"), R3], "Bring Em Out", "T.I.");
    expect(r.count).toBe(2);
    expect(r.row).toBeNull();
  });

  it("returns null for an empty screen", () => {
    const r = pickTrack([], "Bring Em Out", "T.I.");
    expect(r.count).toBe(0);
    expect(r.row).toBeNull();
  });
});

describe("byThemAlone", () => {
  it("is true for the explicit solo row", () => {
    expect(byThemAlone(R1.desc, "Bring Em Out", "T.I.")).toBe(true);
  });

  it("is true for the clean solo row", () => {
    expect(byThemAlone(R2.desc, "Bring Em Out", "T.I.")).toBe(true);
  });

  it("is false for the row with another artist", () => {
    expect(byThemAlone(R3.desc, "Bring Em Out", "T.I.")).toBe(false);
  });

  it("is false for a different song", () => {
    expect(byThemAlone("Select track Walk It Out by Unk,2:53", "Bring Em Out", "T.I.")).toBe(false);
  });

  it("ignores letter case", () => {
    expect(byThemAlone(R1.desc, "bring em out", "t.i.")).toBe(true);
  });
});

const LONG = "Feel Good Inc. (feat. David Jolicoeur, Kelvin Mercer & Vincent Mason)";
const ARTIST = "Gorillaz";
const GROUP_ROW = "Select track Feel Good Inc. by Gorillaz, De La Soul,3:42";
const REMIX_ROW = "Select track Feel Good Inc. (Stanton Warriors Remix) by Gorillaz,7:24";
const COVER_ROW = "Select track Feel Good Inc. by Renegade Regime,3:43";
const SOLO_ROW = "Select track Feel Good Inc. by Gorillaz,3:42";
const OTHER_FIRST_ROW = "Select track Feel Good Inc. by De La Soul, Gorillaz,3:42";
const FEAT_ROW = "Select track Feel Good Inc. (feat. Someone Else) by Gorillaz,3:42";

describe("last resort: a featured part Instagram does not write", () => {
  it("sameTrack still refuses the group row", () => {
    expect(sameTrack(GROUP_ROW, LONG, ARTIST)).toBeNull();
  });

  it("baseTrack matches the group row", () => {
    expect(baseTrack(GROUP_ROW, LONG, ARTIST)).toEqual({ title: "Feel Good Inc.", artist: "Gorillaz, De La Soul" });
  });

  it("baseTrack returns null for remix, cover, other-first and feat rows", () => {
    expect(baseTrack(REMIX_ROW, LONG, ARTIST)).toBeNull();
    expect(baseTrack(COVER_ROW, LONG, ARTIST)).toBeNull();
    expect(baseTrack(OTHER_FIRST_ROW, LONG, ARTIST)).toBeNull();
    expect(baseTrack(FEAT_ROW, LONG, ARTIST)).toBeNull();
  });

  it("baseTrack matches a plain title and refuses a cover", () => {
    expect(baseTrack(GROUP_ROW, "Feel Good Inc.", ARTIST)).not.toBeNull();
    expect(baseTrack(COVER_ROW, "Feel Good Inc.", ARTIST)).toBeNull();
  });

  it("pickTrack uses the last resort only when asked", () => {
    const nodes = [node(GROUP_ROW), node(REMIX_ROW), node(COVER_ROW)];
    const off = pickTrack(nodes, LONG, ARTIST);
    expect(off.count).toBe(0);
    expect(off.row).toBeNull();
    const on = pickTrack(nodes, LONG, ARTIST, true);
    expect(on.count).toBe(1);
    expect(on.row?.desc).toBe(GROUP_ROW);
  });

  it("pickTrack returns null when two rows fit the last resort", () => {
    const nodes = [node(GROUP_ROW), node(SOLO_ROW)];
    const r = pickTrack(nodes, LONG, ARTIST, true);
    expect(r.count).toBe(2);
    expect(r.row).toBeNull();
  });

  it("the last resort is not used when the strict rules find a row", () => {
    const featDesc = "Select track Feel Good Inc. (feat. David Jolicoeur, Kelvin Mercer & Vincent Mason) by Gorillaz,3:42";
    const nodes = [node(featDesc), node(GROUP_ROW)];
    const r = pickTrack(nodes, LONG, ARTIST, true);
    expect(r.count).toBe(1);
    expect(r.row?.desc).toBe(featDesc);
  });

  it("barNames matches the group row against itself", () => {
    expect(barNames(GROUP_ROW, GROUP_ROW, LONG, ARTIST)).toEqual({ title: "Feel Good Inc.", artist: "Gorillaz, De La Soul" });
  });

  it("barNames refuses a different version", () => {
    expect(barNames(GROUP_ROW, SOLO_ROW, LONG, ARTIST)).toBeNull();
    expect(barNames(GROUP_ROW, COVER_ROW, LONG, ARTIST)).toBeNull();
  });

  it("barNames behaves like sameTrack for a strict row", () => {
    expect(barNames(SOLO_ROW, SOLO_ROW, "Feel Good Inc.", ARTIST)).toEqual({ title: "Feel Good Inc.", artist: "Gorillaz" });
    expect(barNames(SOLO_ROW, COVER_ROW, "Feel Good Inc.", ARTIST)).toBeNull();
  });
});
