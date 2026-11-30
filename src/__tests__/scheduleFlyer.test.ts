import { describe, it, expect } from "vitest";
import { showAt, weekdayNote, suggestTimes, suggestWords, lateTimes, type Flyer } from "@/lib/schedule/flyer";

function flyer(partial: Partial<Flyer>): Flyer {
  return {
    date: null,
    time: null,
    weekday: "",
    venue: "",
    title: "",
    ...partial,
  };
}

describe("showAt", () => {
  it("returns null when there is no date", () => {
    const now = new Date(2024, 5, 15, 12, 0).getTime();
    expect(showAt(flyer({ date: null }), now)).toBeNull();
  });

  it("a December flyer read in November uses this year", () => {
    const now = new Date(2024, 10, 15, 12, 0).getTime(); // Nov 15, 2024
    const at = showAt(flyer({ date: { month: 12, day: 25 } }), now);
    expect(at).not.toBeNull();
    const d = new Date(at!);
    expect(d.getFullYear()).toBe(2024);
    expect(d.getMonth()).toBe(11);
    expect(d.getDate()).toBe(25);
  });

  it("a January flyer read in December uses next year", () => {
    const now = new Date(2024, 11, 15, 12, 0).getTime(); // Dec 15, 2024
    const at = showAt(flyer({ date: { month: 1, day: 10 } }), now);
    expect(at).not.toBeNull();
    const d = new Date(at!);
    expect(d.getFullYear()).toBe(2025);
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(10);
  });

  it("a date 10 days ago counts as past (this year)", () => {
    const now = new Date(2024, 5, 15, 12, 0).getTime(); // Jun 15, 2024
    const at = showAt(flyer({ date: { month: 6, day: 5 } }), now);
    expect(at).not.toBeNull();
    const d = new Date(at!);
    expect(d.getFullYear()).toBe(2024);
    expect(d.getMonth()).toBe(5);
    expect(d.getDate()).toBe(5);
  });

  it("no time means 23:59 on that day", () => {
    const now = new Date(2024, 5, 1, 12, 0).getTime();
    const at = showAt(flyer({ date: { month: 6, day: 15 } }), now);
    expect(at).not.toBeNull();
    const d = new Date(at!);
    expect(d.getHours()).toBe(23);
    expect(d.getMinutes()).toBe(59);
  });

  it("uses the flyer's time when present", () => {
    const now = new Date(2024, 5, 1, 12, 0).getTime();
    const at = showAt(flyer({ date: { month: 6, day: 15 }, time: { hour: 19, minute: 30 } }), now);
    expect(at).not.toBeNull();
    const d = new Date(at!);
    expect(d.getHours()).toBe(19);
    expect(d.getMinutes()).toBe(30);
  });
});

describe("weekdayNote", () => {
  it("warns when the flyer's weekday is wrong", () => {
    // Jun 15, 2024 is a Saturday
    const now = new Date(2024, 5, 1, 12, 0).getTime();
    const f = flyer({ date: { month: 6, day: 15 }, weekday: "Friday" });
    const note = weekdayNote(f, now);
    expect(note).toBe("The flyer says Friday, but that date is a Saturday. Check the date.");
  });

  it("returns empty when the weekday is right", () => {
    // Jun 15, 2024 is a Saturday
    const now = new Date(2024, 5, 1, 12, 0).getTime();
    const f = flyer({ date: { month: 6, day: 15 }, weekday: "Saturday" });
    expect(weekdayNote(f, now)).toBe("");
  });

  it("returns empty when there is no date", () => {
    const now = new Date(2024, 5, 1, 12, 0).getTime();
    expect(weekdayNote(flyer({ weekday: "Friday" }), now)).toBe("");
  });

  it("returns empty when the weekday is not an English name", () => {
    const now = new Date(2024, 5, 1, 12, 0).getTime();
    const f = flyer({ date: { month: 6, day: 15 }, weekday: "Vendredi" });
    expect(weekdayNote(f, now)).toBe("");
  });
});

describe("suggestTimes", () => {
  it("keeps both when the day before has not passed", () => {
    const show = new Date(2024, 5, 15, 20, 0).getTime(); // Jun 15, 2024 8 PM
    const now = new Date(2024, 5, 13, 12, 0).getTime(); // Jun 13, 2024 noon
    const out = suggestTimes(show, now);
    expect(out).toHaveLength(2);
    expect(out[0].label).toBe("Day before, 6 PM");
    expect(out[1].label).toBe("Show day, 10 AM");
  });

  it("drops the day before when it has already passed", () => {
    const show = new Date(2024, 5, 15, 20, 0).getTime(); // Jun 15, 2024 8 PM
    const now = new Date(2024, 5, 14, 19, 0).getTime(); // Jun 14, 2024 7 PM (after 6 PM)
    const out = suggestTimes(show, now);
    expect(out).toHaveLength(1);
    expect(out[0].label).toBe("Show day, 10 AM");
  });

  it("drops both when the show is in the past", () => {
    const show = new Date(2024, 5, 15, 20, 0).getTime();
    const now = new Date(2024, 5, 16, 12, 0).getTime();
    expect(suggestTimes(show, now)).toHaveLength(0);
  });
});

describe("suggestWords", () => {
  it("returns empty when there is no date or time", () => {
    const now = new Date(2024, 5, 1, 12, 0).getTime();
    expect(suggestWords(flyer({ date: { month: 6, day: 15 } }), now)).toEqual([]);
    expect(suggestWords(flyer({ time: { hour: 19, minute: 30 } }), now)).toEqual([]);
  });

  it("returns empty when the show is in the past", () => {
    const now = new Date(2024, 5, 16, 12, 0).getTime();
    const f = flyer({ date: { month: 6, day: 15 }, time: { hour: 19, minute: 30 } });
    expect(suggestWords(f, now)).toEqual([]);
  });

  it("formats 19:30 with minutes", () => {
    // Jun 15, 2024 is a Saturday
    const now = new Date(2024, 5, 1, 12, 0).getTime();
    const f = flyer({ date: { month: 6, day: 15 }, time: { hour: 19, minute: 30 } });
    expect(suggestWords(f, now)).toEqual(["SATURDAY 7:30PM", "TONIGHT 7:30PM"]);
  });

  it("omits minutes when they are zero", () => {
    // Jun 15, 2024 is a Saturday
    const now = new Date(2024, 5, 1, 12, 0).getTime();
    const f = flyer({ date: { month: 6, day: 15 }, time: { hour: 20, minute: 0 } });
    expect(suggestWords(f, now)).toEqual(["SATURDAY 8PM", "TONIGHT 8PM"]);
  });
});

describe("lateTimes", () => {
  it("keeps times at or after the show", () => {
    const show = new Date(2024, 5, 15, 20, 0).getTime();
    const before = new Date(2024, 5, 15, 19, 0).getTime();
    const at = show;
    const after = new Date(2024, 5, 15, 21, 0).getTime();
    expect(lateTimes([before, at, after], show)).toEqual([at, after]);
  });

  it("returns empty when none are late", () => {
    const show = new Date(2024, 5, 15, 20, 0).getTime();
    const before = new Date(2024, 5, 15, 19, 0).getTime();
    expect(lateTimes([before], show)).toEqual([]);
  });
});
