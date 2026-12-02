import { describe, expect, it } from "vitest";
import { byThemAlone, pickTrack } from "../../desktop/lib/songPick.mjs";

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
