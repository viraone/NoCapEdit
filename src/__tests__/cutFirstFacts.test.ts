import { describe, expect, it } from "vitest";
import { parseCutFirst } from "@/lib/coach/cutFirstFacts";

describe("parseCutFirst", () => {
  it("parses a standard verdict line", () => {
    expect(parseCutFirst("Cut it down first: 53s long (aim for 15 to 30)")).toEqual({
      seconds: 53,
      min: 15,
      max: 30,
    });
  });

  it("parses a decimal seconds value", () => {
    expect(parseCutFirst("Cut it down first: 53.5s long (aim for 7 to 15)")).toEqual({
      seconds: 53.5,
      min: 7,
      max: 15,
    });
  });

  it("parses case-insensitively and ignores trailing text", () => {
    expect(parseCutFirst("cut it down first: 61s long (aim for 15 to 30). More text.")).toEqual({
      seconds: 61,
      min: 15,
      max: 30,
    });
  });

  it("returns null when numbers are missing", () => {
    expect(parseCutFirst("Cut it down first: use Length, at the top of Why each check.")).toBeNull();
  });

  it("returns null when the prefix is missing", () => {
    expect(parseCutFirst("Subtitles are on")).toBeNull();
  });

  it("returns null for empty text", () => {
    expect(parseCutFirst("")).toBeNull();
  });
});
