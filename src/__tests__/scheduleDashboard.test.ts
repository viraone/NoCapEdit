import { describe, expect, it } from "vitest";
import type { ScheduledItem, ScheduleOptions, ScheduleWanted } from "@/lib/schedule/scheduleBridge";
import {
  countdownText,
  nextUp,
  projectStamp,
  quickTimes,
  sections,
  templateFrom,
  templateSlot,
  weekDays,
} from "@/lib/schedule/dashboard";

const opts = (): ScheduleOptions => ({
  mute: false,
  overlay: "",
  overlayAt: "top",
  linkUrl: "",
  linkLabel: "",
  linkAt: "top",
  music: null,
  mentions: [],
});

const item = (over: Partial<ScheduledItem> & { id: string; at: number }): ScheduledItem => ({
  name: "clip.mp4",
  source: "video",
  status: "scheduled",
  note: "",
  details: [],
  maybePosted: false,
  createdAt: 0,
  finishedAt: null,
  thumb: "",
  audience: "story",
  highlight: "",
  options: opts(),
  ...over,
});

describe("sections", () => {
  const now = new Date(2026, 11, 3, 10, 0).getTime(); // Thursday
  const today = new Date(2026, 11, 3, 12, 0).getTime();
  const tomorrow = new Date(2026, 11, 4, 12, 0).getTime();
  const week = new Date(2026, 11, 6, 12, 0).getTime();
  const later = new Date(2026, 11, 12, 12, 0).getTime();
  const earlier = new Date(2026, 11, 1, 12, 0).getTime();

  it("returns only non-empty sections in order", () => {
    const items = [
      item({ id: "n1", at: today, status: "needsYou" }),
      item({ id: "t1", at: today }),
      item({ id: "tm1", at: tomorrow }),
      item({ id: "w1", at: week }),
      item({ id: "l1", at: later }),
      item({ id: "h1", at: earlier, status: "shared", finishedAt: earlier }),
    ];
    const result = sections(items, now);
    expect(result.map((s) => s.key)).toEqual(["needsYou", "today", "tomorrow", "week", "later", "history"]);
    expect(result.map((s) => s.title)).toEqual(["Needs you", "Today", "Tomorrow", "This week", "Later", "History"]);
  });

  it("skips empty sections", () => {
    const items = [item({ id: "t1", at: today })];
    const result = sections(items, now);
    expect(result).toHaveLength(1);
    expect(result[0].key).toBe("today");
  });

  it("needsYou sorts soonest first", () => {
    const items = [
      item({ id: "n2", at: tomorrow, status: "needsYou" }),
      item({ id: "n1", at: today, status: "missed" }),
    ];
    const result = sections(items, now);
    expect(result[0].items.map((i) => i.id)).toEqual(["n1", "n2"]);
  });

  it("history sorts newest first by finishedAt", () => {
    const items = [
      item({ id: "h1", at: earlier, status: "shared", finishedAt: earlier }),
      item({ id: "h2", at: earlier, status: "shared", finishedAt: today }),
    ];
    const result = sections(items, now);
    expect(result[0].items.map((i) => i.id)).toEqual(["h2", "h1"]);
  });

  it("earlier items go to today", () => {
    const items = [item({ id: "e1", at: earlier })];
    const result = sections(items, now);
    expect(result[0].key).toBe("today");
  });

  it("week covers 2..6 days, later 7+", () => {
    const items = [
      item({ id: "w1", at: week }),
      item({ id: "l1", at: later }),
    ];
    const result = sections(items, now);
    expect(result.map((s) => s.key)).toEqual(["week", "later"]);
  });
});

describe("nextUp", () => {
  const now = new Date(2026, 11, 3, 10, 0).getTime();

  it("returns the scheduled item with smallest at", () => {
    const items = [
      item({ id: "a", at: now + 5000 }),
      item({ id: "b", at: now + 1000 }),
      item({ id: "c", at: now + 3000, status: "needsYou" }),
    ];
    expect(nextUp(items, now)?.id).toBe("b");
  });

  it("returns null when no scheduled items", () => {
    const items = [item({ id: "a", at: now, status: "shared" })];
    expect(nextUp(items, now)).toBeNull();
  });
});

describe("countdownText", () => {
  const now = new Date(2026, 11, 3, 10, 0).getTime();

  it("past or under a minute is now", () => {
    expect(countdownText(now - 1, now)).toBe("now");
    expect(countdownText(now + 30_000, now)).toBe("now");
  });

  it("under an hour shows minutes", () => {
    expect(countdownText(now + 12 * 60_000, now)).toBe("in 12 min");
  });

  it("under a day shows hours and minutes", () => {
    expect(countdownText(now + 2 * 3_600_000 + 5 * 60_000, now)).toBe("in 2 h 5 min");
  });

  it("under a day with zero minutes omits minutes", () => {
    expect(countdownText(now + 2 * 3_600_000, now)).toBe("in 2 h");
  });

  it("a day or more shows days and hours", () => {
    expect(countdownText(now + 3 * 86_400_000 + 4 * 3_600_000, now)).toBe("in 3 d 4 h");
  });

  it("a day or more with zero hours omits hours", () => {
    expect(countdownText(now + 3 * 86_400_000, now)).toBe("in 3 d");
  });
});

describe("weekDays", () => {
  const now = new Date(2026, 11, 3, 10, 0).getTime(); // Thursday

  it("returns exactly 7 entries starting today", () => {
    const days = weekDays([], now);
    expect(days).toHaveLength(7);
    expect(days[0].label).toBe("Thu");
    expect(days[0].date).toBe(3);
    expect(days[1].label).toBe("Fri");
    expect(days[6].label).toBe("Wed");
  });

  it("groups items by date, excluding shared", () => {
    const todayItem = item({ id: "t", at: new Date(2026, 11, 3, 14, 0).getTime() });
    const sharedItem = item({ id: "s", at: new Date(2026, 11, 3, 15, 0).getTime(), status: "shared" });
    const tomorrowItem = item({ id: "tm", at: new Date(2026, 11, 4, 9, 0).getTime() });
    const days = weekDays([todayItem, sharedItem, tomorrowItem], now);
    expect(days[0].items.map((i) => i.id)).toEqual(["t"]);
    expect(days[1].items.map((i) => i.id)).toEqual(["tm"]);
  });

  it("items within a day are ascending", () => {
    const a = item({ id: "a", at: new Date(2026, 11, 3, 16, 0).getTime() });
    const b = item({ id: "b", at: new Date(2026, 11, 3, 11, 0).getTime() });
    const days = weekDays([a, b], now);
    expect(days[0].items.map((i) => i.id)).toEqual(["b", "a"]);
  });
});

describe("quickTimes", () => {
  const current = new Date(2026, 11, 3, 10, 0).getTime();

  it("returns three labels", () => {
    const times = quickTimes(current);
    expect(times.map((t) => t.label)).toEqual(["+1 hour", "+1 day", "+1 week"]);
  });

  it("computes correct times", () => {
    const times = quickTimes(current);
    expect(times[0].at).toBe(new Date(2026, 11, 3, 11, 0).getTime());
    expect(times[1].at).toBe(new Date(2026, 11, 4, 10, 0).getTime());
    expect(times[2].at).toBe(new Date(2026, 11, 10, 10, 0).getTime());
  });
});

describe("templateSlot", () => {
  it("next Friday 12:00 after Thursday 13:00", () => {
    const now = new Date(2026, 11, 3, 13, 0).getTime(); // Thursday
    const template = { id: "t", name: "Fri", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: opts() };
    expect(templateSlot(template, now)).toBe(new Date(2026, 11, 4, 12, 0).getTime());
  });

  it("same weekday before the time gives today", () => {
    const now = new Date(2026, 11, 4, 10, 0).getTime(); // Friday
    const template = { id: "t", name: "Fri", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: opts() };
    expect(templateSlot(template, now)).toBe(new Date(2026, 11, 4, 12, 0).getTime());
  });

  it("same weekday at the time gives next week", () => {
    const now = new Date(2026, 11, 4, 12, 0).getTime(); // Friday 12:00
    const template = { id: "t", name: "Fri", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: opts() };
    expect(templateSlot(template, now)).toBe(new Date(2026, 11, 11, 12, 0).getTime());
  });
});

describe("templateFrom", () => {
  it("extracts weekday and time, copies options deeply", () => {
    const source: ScheduleWanted = {
      at: new Date(2026, 11, 4, 14, 30).getTime(), // Friday
      audience: "close",
      highlight: "Best of",
      options: { ...opts(), mentions: ["a", "b"], music: { title: "Song", artist: "Band" } },
    };
    const tpl = templateFrom(source, "  Friday slot  ", "id1");
    expect(tpl.id).toBe("id1");
    expect(tpl.name).toBe("Friday slot");
    expect(tpl.weekday).toBe(5);
    expect(tpl.time).toBe("14:30");
    expect(tpl.audience).toBe("close");
    expect(tpl.highlight).toBe("Best of");
    expect(tpl.options.mentions).toEqual(["a", "b"]);
    expect(tpl.options.mentions).not.toBe(source.options.mentions);
    expect(tpl.options.music).toEqual({ title: "Song", artist: "Band" });
    expect(tpl.options.music).not.toBe(source.options.music);
  });

  it("null music stays null", () => {
    const source: ScheduleWanted = {
      at: new Date(2026, 11, 4, 9, 0).getTime(),
      audience: "story",
      highlight: "",
      options: opts(),
    };
    const tpl = templateFrom(source, "x", "id2");
    expect(tpl.options.music).toBeNull();
    expect(tpl.time).toBe("09:00");
  });
});

describe("projectStamp", () => {
  it("ignores updatedAt", () => {
    expect(projectStamp({ a: 1, updatedAt: 5 })).toBe(projectStamp({ a: 1, updatedAt: 9 }));
  });

  it("differs on real content change", () => {
    expect(projectStamp({ a: 1, updatedAt: 5 })).not.toBe(projectStamp({ a: 2, updatedAt: 5 }));
  });

  it("returns an unsigned 32-bit number", () => {
    const stamp = projectStamp({ x: "hello" });
    expect(stamp).toBeGreaterThanOrEqual(0);
    expect(stamp).toBeLessThanOrEqual(0xffffffff);
  });
});
