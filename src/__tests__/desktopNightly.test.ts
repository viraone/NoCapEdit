import { describe, expect, it } from "vitest";
import { nightlyDue } from "../../desktop/lib/nightly.mjs";

const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();

describe("nightlyDue", () => {
  it("is null outside 8 PM to 11 PM", () => {
    const item = { id: "a", status: "scheduled", at: at(26, 9) };
    expect(nightlyDue([item], () => null, at(25, 19, 59))).toBeNull();
    expect(nightlyDue([item], () => null, at(25, 23, 0))).toBeNull();
    expect(nightlyDue([item], () => null, at(25, 20, 0))).toBe(item);
    expect(nightlyDue([item], () => null, at(25, 22, 59))).toBe(item);
  });

  it("picks only items due tomorrow", () => {
    const laterToday = { id: "later", status: "scheduled", at: at(25, 21) };
    const dayAfter = { id: "after", status: "scheduled", at: at(27, 9) };
    const tonight = { id: "tonight", status: "scheduled", at: at(26, 0, 30) };
    const now = at(25, 20, 30);
    expect(nightlyDue([laterToday], () => null, now)).toBeNull();
    expect(nightlyDue([dayAfter], () => null, now)).toBeNull();
    expect(nightlyDue([tonight], () => null, now)).toBe(tonight);
  });

  it("skips items whose status is not scheduled", () => {
    const item = { id: "a", status: "paused", at: at(26, 9) };
    expect(nightlyDue([item], () => null, at(25, 20))).toBeNull();
  });

  it("picks the earlier of two due tomorrow, then the other once the first is tried this evening", () => {
    const early = { id: "early", status: "scheduled", at: at(26, 9) };
    const late = { id: "late", status: "scheduled", at: at(26, 12) };
    const now = at(25, 20);
    expect(nightlyDue([late, early], () => null, now)).toBe(early);
    expect(nightlyDue([late, early], (id) => (id === "early" ? { at: at(25, 20, 30), ok: true } : null), now)).toBe(late);
    expect(nightlyDue([late, early], (id) => (id === "early" ? { at: at(25, 20, 30), ok: false } : null), now)).toBe(late);
  });

  it("skips a passing rehearsal from this morning, picks a failed one, and picks a passing one from yesterday", () => {
    const item = { id: "a", status: "scheduled", at: at(26, 9) };
    const now = at(25, 20);
    expect(nightlyDue([item], () => ({ at: at(25, 8), ok: true }), now)).toBeNull();
    expect(nightlyDue([item], () => ({ at: at(25, 8), ok: false }), now)).toBe(item);
    expect(nightlyDue([item], () => ({ at: at(24, 8), ok: true }), now)).toBe(item);
  });
});
