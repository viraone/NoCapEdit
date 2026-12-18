import { describe, it, expect } from "vitest";
import { storyMissing } from "../../desktop/lib/storyMissing.mjs";

describe("storyMissing", () => {
  it("returns empty array when all parts are present", () => {
    const pieces = [
      { label: "Why" },
      { label: "Proof" },
      { label: "Ending" },
    ];
    const result = storyMissing({
      pieces,
      found: {},
      fill: {},
      askFailed: false,
    });
    expect(result).toEqual([]);
  });

  it("returns 'none' for missing parts when no model failure", () => {
    const pieces = [{ label: "Why" }];
    const result = storyMissing({
      pieces,
      found: {},
      fill: {},
      askFailed: false,
    });
    expect(result).toEqual([
      { name: "Proof", reason: "none" },
      { name: "Ending", reason: "none" },
    ]);
  });

  it("returns 'proofLast' for Ending if Proof is present but Ending is missing and chosen", () => {
    const pieces = [{ label: "Proof" }];
    const result = storyMissing({
      pieces,
      found: { Ending: {} },
      fill: {},
      askFailed: false,
    });
    expect(result).toEqual([
      { name: "Why", reason: "none" },
      { name: "Ending", reason: "proofLast" },
    ]);
  });

  it("returns 'noRoom' for missing part if chosen but no conflict", () => {
    const pieces = [{ label: "Why" }];
    const result = storyMissing({
      pieces,
      found: { Proof: {} },
      fill: {},
      askFailed: false,
    });
    expect(result).toEqual([
      { name: "Proof", reason: "noRoom" },
      { name: "Ending", reason: "none" },
    ]);
  });

  it("returns 'noModel' if askFailed and part is missing and not chosen", () => {
    const pieces: { label?: string }[] = [];
    const result = storyMissing({
      pieces,
      found: {},
      fill: {},
      askFailed: true,
    });
    expect(result).toEqual([
      { name: "Why", reason: "noModel" },
      { name: "Proof", reason: "noModel" },
      { name: "Ending", reason: "noModel" },
    ]);
  });
});
