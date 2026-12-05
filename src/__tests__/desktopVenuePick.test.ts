import { describe, it, expect } from "vitest";
import { pickVenue } from "../../desktop/lib/venuePick.mjs";

describe("pickVenue", () => {
  it("matches prefix when unique", () => {
    const titles = ["Rickshaw Restaurant and Lounge", "Charlotte Restaurant & Lounge", "Red Bowls Restaurant"];
    const r = pickVenue(titles, "Rickshaw Restaurant");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.index).toBe(0);
  });

  it("matches exact ignoring case and spaces", () => {
    const titles = ["Rickshaw Restaurant and Lounge", "Charlotte Restaurant & Lounge", "Red Bowls Restaurant"];
    const r = pickVenue(titles, "rickshaw  restaurant and lounge");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.index).toBe(0);
  });

  it("exact title wins over longer one", () => {
    const titles = ["Rickshaw Restaurant and Lounge", "Rickshaw Restaurant"];
    const r = pickVenue(titles, "Rickshaw Restaurant");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.index).toBe(1);
  });

  it("two longer ones -> not ok, why contains both names", () => {
    const titles = ["Rickshaw Restaurant and Lounge", "Rickshaw Restaurant Bar"];
    const r = pickVenue(titles, "Rickshaw Restaurant");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.why.includes("Rickshaw Restaurant and Lounge")).toBe(true);
      expect(r.why.includes("Rickshaw Restaurant Bar")).toBe(true);
    }
  });

  it("same exact name twice -> not ok", () => {
    const titles = ["Rickshaw Restaurant", "Rickshaw Restaurant"];
    const r = pickVenue(titles, "Rickshaw Restaurant");
    expect(r.ok).toBe(false);
  });

  it("one typed word -> not ok, why contains title", () => {
    const titles = ["Rickshaw Restaurant and Lounge"];
    const r = pickVenue(titles, "Rickshaw");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.why.includes("Rickshaw Restaurant and Lounge")).toBe(true);
  });

  it("partial word -> not ok", () => {
    const titles = ["Rickshaw Restaurant and Lounge"];
    const r = pickVenue(titles, "Rickshaw Rest");
    expect(r.ok).toBe(false);
  });

  it("empty titles -> not ok, specific why", () => {
    const r = pickVenue([], "X");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.why).toBe('Instagram has no location called "X".');
  });

  it("curly apostrophe matches straight", () => {
    const titles = ["Joe’s Place"];
    const r = pickVenue(titles, "Joe's Place");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.index).toBe(0);
  });
});
