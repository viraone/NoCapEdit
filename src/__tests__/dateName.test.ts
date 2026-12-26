import { describe, expect, it } from "vitest";
import { formatDateProjectName, isDateProjectName, renamedDateProjectName } from "@/lib/models/dateName";

describe("formatDateProjectName", () => {
  it("formats morning time correctly", () => {
    expect(formatDateProjectName(new Date(2026, 11, 26, 8, 45))).toBe("12-26-2026 8.45 AM");
  });

  it("formats midnight correctly", () => {
    expect(formatDateProjectName(new Date(2026, 11, 26, 0, 3))).toBe("12-26-2026 12.03 AM");
  });

  it("formats noon correctly", () => {
    expect(formatDateProjectName(new Date(2026, 11, 26, 12, 0))).toBe("12-26-2026 12.00 PM");
  });

  it("formats afternoon time correctly", () => {
    expect(formatDateProjectName(new Date(2026, 11, 26, 15, 7))).toBe("12-26-2026 3.07 PM");
  });

  it("formats late night time correctly", () => {
    expect(formatDateProjectName(new Date(2026, 11, 26, 23, 59))).toBe("12-26-2026 11.59 PM");
  });

  it("uses the current local date when no date is given", () => {
    const now = new Date();
    const expected = `${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}-${now.getFullYear()}`;
    expect(formatDateProjectName().startsWith(expected)).toBe(true);
  });
});

describe("isDateProjectName", () => {
  it("returns true for date only formats", () => {
    expect(isDateProjectName("12-25-2026")).toBe(true);
    expect(isDateProjectName("1-5-2026")).toBe(true);
    expect(isDateProjectName("12/25/2026")).toBe(true);
    expect(isDateProjectName("2026-12-25")).toBe(true);
  });

  it("returns true for date with time formats", () => {
    expect(isDateProjectName("12-26-2026 8.45 AM")).toBe(true);
    expect(isDateProjectName("12-26-2026 8:45 PM")).toBe(true);
    expect(isDateProjectName("12-26-2026 12.05 pm")).toBe(true);
    expect(isDateProjectName("12-26-2026 14.30")).toBe(true);
    expect(isDateProjectName("12-26-2026 08:45")).toBe(true);
  });

  it("returns false for typed or invalid names", () => {
    expect(isDateProjectName("video_1")).toBe(false);
    expect(isDateProjectName("Untitled reel")).toBe(false);
    expect(isDateProjectName("12-25-2026 final")).toBe(false);
    expect(isDateProjectName("Show 12-25-2026")).toBe(false);
    expect(isDateProjectName("13-01-2026")).toBe(false);
    expect(isDateProjectName("12-32-2026")).toBe(false);
    expect(isDateProjectName("00-10-2026")).toBe(false);
    expect(isDateProjectName("12-25-2026 13.00 AM")).toBe(false);
    expect(isDateProjectName("12-25-2026 8.65 AM")).toBe(false);
    expect(isDateProjectName("")).toBe(false);
    expect(isDateProjectName("   ")).toBe(false);
  });
});

describe("renamedDateProjectName", () => {
  it("renames a date name to the new formatted date", () => {
    expect(renamedDateProjectName("12-25-2026", new Date(2026, 11, 26, 8, 45))).toBe("12-26-2026 8.45 AM");
  });

  it("renames a date with time name to the new formatted date", () => {
    expect(renamedDateProjectName("12-25-2026 3.10 PM", new Date(2026, 11, 26, 8, 45))).toBe("12-26-2026 8.45 AM");
  });

  it("returns null if the name is already the current formatted date", () => {
    expect(renamedDateProjectName("12-26-2026 8.45 AM", new Date(2026, 11, 26, 8, 45))).toBe(null);
  });

  it("returns null for typed names", () => {
    expect(renamedDateProjectName("video_1")).toBe(null);
    expect(renamedDateProjectName("Untitled reel")).toBe(null);
  });
});
