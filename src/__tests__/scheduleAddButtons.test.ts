import { describe, expect, it } from "vitest";
import { hasWaiting } from "@/lib/schedule/addButtons";

describe("hasWaiting", () => {
  it("returns false for an empty list", () => {
    expect(hasWaiting([])).toBe(false);
  });

  it("returns true for status scheduled", () => {
    expect(hasWaiting([{ status: "scheduled" }])).toBe(true);
  });

  it("returns true for status posting", () => {
    expect(hasWaiting([{ status: "posting" }])).toBe(true);
  });

  it("returns true for status sharing", () => {
    expect(hasWaiting([{ status: "sharing" }])).toBe(true);
  });

  it("returns false for status shared", () => {
    expect(hasWaiting([{ status: "shared" }])).toBe(false);
  });

  it("returns false for status needsYou", () => {
    expect(hasWaiting([{ status: "needsYou" }])).toBe(false);
  });

  it("returns false for status missed", () => {
    expect(hasWaiting([{ status: "missed" }])).toBe(false);
  });

  it("returns false for a mixed list of non-waiting statuses", () => {
    expect(
      hasWaiting([{ status: "shared" }, { status: "needsYou" }])
    ).toBe(false);
  });

  it("returns true for a mixed list containing a waiting status", () => {
    expect(
      hasWaiting([{ status: "missed" }, { status: "sharing" }])
    ).toBe(true);
  });
});
