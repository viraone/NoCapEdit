import { describe, it, expect } from "vitest";
import { missingNotes } from "@/lib/coach/missingNotes";

describe("missingNotes", () => {
  it("returns [] when missing is undefined", () => {
    expect(missingNotes(undefined, [], [], 36)).toEqual([]);
  });

  it("returns the Proof none sentence", () => {
    const result = missingNotes(
      [{ name: "Proof", reason: "none" }],
      [{ label: "Why" }],
      ["Opening", "How it works", "Ending"],
      36
    );
    expect(result).toEqual([
      "No Proof: I found no line telling of something that already happened, such as a smell that went away.",
    ]);
  });

  it("uses How it works shown name for Why", () => {
    const result = missingNotes(
      [{ name: "Why", reason: "none" }],
      [],
      ["Opening"],
      36
    );
    expect(result).toEqual([
      "No How it works: I found no line that explains how it works.",
    ]);
  });

  it("uses Ending shown name and sentence", () => {
    const result = missingNotes(
      [{ name: "Ending", reason: "none" }],
      [],
      ["Opening", "How it works", "Proof"],
      36
    );
    expect(result).toEqual([
      "No Ending: I found no closing line that fits.",
    ]);
  });

  it("skips a part whose label matches a piece label", () => {
    const result = missingNotes(
      [{ name: "Proof", reason: "none" }],
      [{ label: "Proof" }],
      ["Opening"],
      36
    );
    expect(result).toEqual([]);
  });

  it("skips a part whose shown name is in shownNames", () => {
    const result = missingNotes(
      [{ name: "Why", reason: "none" }],
      [],
      ["Opening", "How it works"],
      36
    );
    expect(result).toEqual([]);
  });

  it("skips unknown name", () => {
    const result = missingNotes(
      [{ name: "Hook", reason: "none" }],
      [],
      ["Opening"],
      36
    );
    expect(result).toEqual([]);
  });

  it("skips unknown reason", () => {
    const result = missingNotes(
      [{ name: "Proof", reason: "weird" }],
      [],
      ["Opening"],
      36
    );
    expect(result).toEqual([]);
  });

  it("formats noRoom with max", () => {
    const result = missingNotes(
      [{ name: "Proof", reason: "noRoom" }],
      [],
      ["Opening"],
      12
    );
    expect(result).toEqual([
      "No Proof: there is a line for it, but it did not fit in 12 seconds.",
    ]);
  });

  it("formats noModel", () => {
    const result = missingNotes(
      [{ name: "Why", reason: "noModel" }],
      [],
      ["Opening"],
      36
    );
    expect(result).toEqual([
      "No How it works: the AI did not answer, so it was not checked. Pick again to retry.",
    ]);
  });

  it("formats proofLast", () => {
    const result = missingNotes(
      [{ name: "Proof", reason: "proofLast" }],
      [],
      ["Opening"],
      36
    );
    expect(result).toEqual([
      "No Proof: the Proof line comes later in the video, so it ends the cut.",
    ]);
  });

  it("returns one sentence per missing part", () => {
    const result = missingNotes(
      [
        { name: "Why", reason: "none" },
        { name: "Proof", reason: "none" },
        { name: "Ending", reason: "none" },
      ],
      [],
      ["Opening"],
      36
    );
    expect(result).toEqual([
      "No How it works: I found no line that explains how it works.",
      "No Proof: I found no line telling of something that already happened, such as a smell that went away.",
      "No Ending: I found no closing line that fits.",
    ]);
  });
});
