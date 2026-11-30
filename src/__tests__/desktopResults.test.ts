import { describe, it, expect } from "vitest";
import {
  BEFORE_MS,
  AFTER_MS,
  insightDate,
  rowsAged,
  oldestInView,
  rowKey,
  insightNumbers,
} from "../../desktop/lib/results.mjs";

describe("results constants", () => {
  it("exposes the before/after windows", () => {
    expect(BEFORE_MS).toBe(20 * 60 * 1000);
    expect(AFTER_MS).toBe(5 * 60 * 1000);
  });
});

describe("insightDate", () => {
  it("parses a full timestamp into local ms", () => {
    const near = new Date(2024, 10, 30, 10, 30).getTime();
    const got = insightDate("November 30 at 10:27 AM", near);
    expect(got).toBe(new Date(2024, 10, 30, 10, 27).getTime());
  });

  it("handles a narrow no-break space before AM/PM", () => {
    const near = new Date(2024, 10, 30, 10, 30).getTime();
    const got = insightDate("November 30 at 10:27\u202FAM", near);
    expect(got).toBe(new Date(2024, 10, 30, 10, 27).getTime());
  });

  it("treats 12:05 AM as just after midnight", () => {
    const near = new Date(2024, 10, 30, 0, 30).getTime();
    const got = insightDate("November 30 at 12:05 AM", near);
    expect(got).toBe(new Date(2024, 10, 30, 0, 5).getTime());
  });

  it("treats 12:05 PM as just after noon", () => {
    const near = new Date(2024, 10, 30, 12, 30).getTime();
    const got = insightDate("November 30 at 12:05 PM", near);
    expect(got).toBe(new Date(2024, 10, 30, 12, 5).getTime());
  });

  it("picks the previous year for a December date read in early January", () => {
    const near = new Date(2025, 0, 3, 12, 0).getTime();
    const got = insightDate("December 30 at 10:27 AM", near);
    expect(got).toBe(new Date(2024, 11, 30, 10, 27).getTime());
  });

  it("returns null for anything else", () => {
    const near = new Date(2024, 10, 30, 10, 30).getTime();
    expect(insightDate("not a date", near)).toBeNull();
    expect(insightDate("November 30 at 13:27 AM", near)).toBeNull();
    expect(insightDate("November 30 10:27 AM", near)).toBeNull();
  });
});

describe("rowsAged", () => {
  it("keeps ages within 1.5 of their own unit", () => {
    const nodes = [
      { id: "ig_text", text: "4h", desc: "", x: 0, y: 0 },
      { id: "ig_text", text: "5h", desc: "", x: 0, y: 100 },
      { id: "ig_text", text: "2h", desc: "", x: 0, y: 200 },
    ];
    const fourHours = 4 * 60 * 60 * 1000;
    const kept = rowsAged(nodes, fourHours).map((n) => n.text);
    expect(kept).toEqual(["4h", "5h"]);
  });

  it("keeps a day age for a 30-hour target", () => {
    const nodes = [{ id: "ig_text", text: "1d", desc: "", x: 0, y: 0 }];
    const thirtyHours = 30 * 60 * 60 * 1000;
    expect(rowsAged(nodes, thirtyHours).map((n) => n.text)).toEqual(["1d"]);
  });

  it("ignores nodes that are not row ages", () => {
    const nodes = [{ id: "username", text: "4h", desc: "", x: 0, y: 0 }];
    expect(rowsAged(nodes, 4 * 60 * 60 * 1000)).toEqual([]);
  });
});

describe("oldestInView", () => {
  it("returns the largest row age in ms", () => {
    const nodes = [
      { id: "ig_text", text: "4h", desc: "", x: 0, y: 0 },
      { id: "ig_text", text: "2d", desc: "", x: 0, y: 100 },
      { id: "ig_text", text: "35m", desc: "", x: 0, y: 200 },
    ];
    expect(oldestInView(nodes)).toBe(2 * 24 * 60 * 60 * 1000);
  });

  it("returns 0 when none", () => {
    expect(oldestInView([])).toBe(0);
    expect(oldestInView([{ id: "username", text: "2d", desc: "", x: 0, y: 0 }])).toBe(0);
  });
});

describe("rowKey", () => {
  it("joins the texts of nodes within the row band", () => {
    const nodes = [
      { id: "ig_text", text: "a", desc: "", x: 0, y: 100 },
      { id: "ig_text", text: "b", desc: "", x: 0, y: 150 },
      { id: "ig_text", text: "far", desc: "", x: 0, y: 300 },
    ];
    const row = { id: "row", text: "", desc: "", x: 0, y: 100 };
    expect(rowKey(nodes, row)).toBe("a|b");
  });
});

describe("insightNumbers", () => {
  it("pairs a left name with its right number", () => {
    const nodes = [
      { text: "Link clicks", desc: "", id: "t", x: 129, y: 2238 },
      { text: "1", desc: "", id: "t", x: 1031, y: 2238 },
      { text: "Views", desc: "", id: "t", x: 541, y: 1841 },
      { text: "16", desc: "", id: "t", x: 541, y: 1934 },
    ];
    expect(insightNumbers(nodes)).toEqual({ linkClicks: 1 });
  });

  it("parses comma and K/M numbers", () => {
    const nodes = [
      { text: "Views", desc: "", id: "t", x: 100, y: 100 },
      { text: "1,204", desc: "", id: "t", x: 1020, y: 100 },
      { text: "Likes", desc: "", id: "t", x: 100, y: 200 },
      { text: "1.2K", desc: "", id: "t", x: 1020, y: 200 },
      { text: "Shares", desc: "", id: "t", x: 100, y: 300 },
      { text: "3M", desc: "", id: "t", x: 1020, y: 300 },
    ];
    expect(insightNumbers(nodes)).toEqual({ views: 1204, likes: 1200, shares: 3000000 });
  });

  it("ignores chart headings with x over 400", () => {
    const nodes = [
      { text: "Views", desc: "", id: "t", x: 541, y: 100 },
      { text: "16", desc: "", id: "t", x: 1020, y: 100 },
    ];
    expect(insightNumbers(nodes)).toEqual({});
  });
});
