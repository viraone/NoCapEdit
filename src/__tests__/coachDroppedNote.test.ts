import { describe, it, expect } from "vitest";
import { droppedNote } from "@/lib/coach/droppedNote";

describe("droppedNote", () => {
  it("returns null for undefined", () => {
    expect(droppedNote(undefined)).toBeNull();
  });

  it("returns null for empty array", () => {
    expect(droppedNote([])).toBeNull();
  });

  it("gives singular text for one item", () => {
    expect(droppedNote([{ fix: "Add captions", why: "already there" }])).toBe(
      "Double-checked: left out 1 suggestion your video already covers.",
    );
  });

  it("gives plural text for two items", () => {
    expect(
      droppedNote([
        { fix: "Add captions", why: "already there" },
        { fix: "Cut the start", why: "already cut" },
      ]),
    ).toBe("Double-checked: left out 2 suggestions your video already covers.");
  });
});

