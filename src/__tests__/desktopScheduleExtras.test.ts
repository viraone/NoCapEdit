import { describe, expect, it } from "vitest";
import {
  emptyExtras,
  extraFor,
  cleanTemplate,
  parseExtras,
  nextWeek,
  templateSlot,
  dueReminders,
} from "../../desktop/lib/scheduleExtras.mjs";

describe("emptyExtras", () => {
  it("returns empty structure", () => {
    expect(emptyExtras()).toEqual({ items: {}, templates: [], reminded: [] });
  });
});

describe("extraFor", () => {
  it("returns defaults for missing id", () => {
    const extras = emptyExtras();
    expect(extraFor(extras, "missing")).toEqual({
      repeat: false,
      repeated: false,
      project: null,
      rehearsal: null,
    });
  });

  it("returns copy of existing extra", () => {
    const extras = {
      items: {
        "1": {
          repeat: true,
          repeated: false,
          project: { id: "p1", stamp: 100 },
          rehearsal: { at: 200, ok: true, notes: ["n1"] },
        },
      },
      templates: [],
      reminded: [],
    };
    const extra = extraFor(extras, "1");
    expect(extra).toEqual({
      repeat: true,
      repeated: false,
      project: { id: "p1", stamp: 100 },
      rehearsal: { at: 200, ok: true, notes: ["n1"] },
    });
    // Ensure it's a copy
    extra.project!.id = "changed";
    expect(extras.items["1"].project!.id).toBe("p1");
  });
});

describe("cleanTemplate", () => {
  it("returns null for non-object", () => {
    expect(cleanTemplate(null)).toBeNull();
    expect(cleanTemplate("string")).toBeNull();
    expect(cleanTemplate(123)).toBeNull();
  });

  it("returns null for invalid id", () => {
    expect(cleanTemplate({ id: "", name: "n", weekday: 0, time: "00:00", options: {} })).toBeNull();
    expect(cleanTemplate({ id: "a".repeat(41), name: "n", weekday: 0, time: "00:00", options: {} })).toBeNull();
    expect(cleanTemplate({ id: "inv@lid", name: "n", weekday: 0, time: "00:00", options: {} })).toBeNull();
  });

  it("returns null for invalid name", () => {
    expect(cleanTemplate({ id: "id", name: "", weekday: 0, time: "00:00", options: {} })).toBeNull();
    expect(cleanTemplate({ id: "id", name: 123, weekday: 0, time: "00:00", options: {} })).toBeNull();
  });

  it("trims and cuts name", () => {
    const t = cleanTemplate({ id: "id", name: "  hello world  ", weekday: 0, time: "00:00", options: {} });
    expect(t?.name).toBe("hello world");
    
    const longName = "a".repeat(70);
    const t2 = cleanTemplate({ id: "id", name: longName, weekday: 0, time: "00:00", options: {} });
    expect(t2?.name).toBe("a".repeat(60));
  });

  it("returns null for invalid weekday", () => {
    expect(cleanTemplate({ id: "id", name: "n", weekday: -1, time: "00:00", options: {} })).toBeNull();
    expect(cleanTemplate({ id: "id", name: "n", weekday: 7, time: "00:00", options: {} })).toBeNull();
    expect(cleanTemplate({ id: "id", name: "n", weekday: 1.5, time: "00:00", options: {} })).toBeNull();
  });

  it("returns null for invalid time", () => {
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "24:00", options: {} })).toBeNull();
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "12:60", options: {} })).toBeNull();
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "1:00", options: {} })).toBeNull();
  });

  it("handles audience", () => {
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "00:00", audience: "close", options: {} })?.audience).toBe("close");
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "00:00", audience: "other", options: {} })?.audience).toBe("story");
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "00:00", options: {} })?.audience).toBe("story");
  });

  it("handles highlight", () => {
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "00:00", highlight: "  hi  ", options: {} })?.highlight).toBe("hi");
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "00:00", highlight: "a".repeat(70), options: {} })?.highlight).toBe("a".repeat(60));
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "00:00", highlight: 123, options: {} })?.highlight).toBe("");
  });

  it("returns null for invalid options", () => {
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "00:00", options: null })).toBeNull();
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "00:00", options: [] })).toBeNull();
    expect(cleanTemplate({ id: "id", name: "n", weekday: 0, time: "00:00", options: "obj" })).toBeNull();
  });

  it("returns valid template", () => {
    const t = cleanTemplate({ id: "id", name: "n", weekday: 1, time: "12:30", options: { a: 1 } });
    expect(t).toEqual({ id: "id", name: "n", weekday: 1, time: "12:30", audience: "story", highlight: "", options: { a: 1 } });
  });
});

describe("parseExtras", () => {
  it("returns empty for null or bad JSON", () => {
    expect(parseExtras(null)).toEqual(emptyExtras());
    expect(parseExtras("not json")).toEqual(emptyExtras());
    expect(parseExtras("[]")).toEqual(emptyExtras());
  });

  it("parses valid items", () => {
    const json = JSON.stringify({
      items: {
        "1": { repeat: true, repeated: false, project: { id: "p", stamp: 1 }, rehearsal: { at: 2, ok: true, notes: ["n"] } },
        "2": { repeat: false, repeated: true },
      },
    });
    const res = parseExtras(json);
    expect(res.items["1"]).toEqual({ repeat: true, repeated: false, project: { id: "p", stamp: 1 }, rehearsal: { at: 2, ok: true, notes: ["n"] } });
    expect(res.items["2"]).toEqual({ repeat: false, repeated: true, project: null, rehearsal: null });
  });

  it("drops bad item fields", () => {
    const json = JSON.stringify({
      items: {
        "1": { repeat: "yes", project: { id: "", stamp: 1 }, rehearsal: { at: "x", ok: true } },
      },
    });
    const res = parseExtras(json);
    expect(res.items["1"]).toEqual({ repeat: false, repeated: false, project: null, rehearsal: null });
  });

  it("limits rehearsal notes to 20", () => {
    const notes = Array(25).fill("n");
    const json = JSON.stringify({
      items: { "1": { rehearsal: { at: 1, ok: true, notes } } },
    });
    const res = parseExtras(json);
    expect(res.items["1"].rehearsal?.notes.length).toBe(20);
  });

  it("parses templates", () => {
    const json = JSON.stringify({
      templates: [
        { id: "t1", name: "n", weekday: 0, time: "00:00", options: {} },
        { id: "bad", name: "", weekday: 0, time: "00:00", options: {} },
      ],
    });
    const res = parseExtras(json);
    expect(res.templates.length).toBe(1);
    expect(res.templates[0].id).toBe("t1");
  });

  it("limits templates to 20", () => {
    const templates = Array(25).fill({ id: "t", name: "n", weekday: 0, time: "00:00", options: {} });
    const json = JSON.stringify({ templates });
    const res = parseExtras(json);
    expect(res.templates.length).toBe(20);
  });

  it("parses reminded, keeping last 100", () => {
    const reminded = Array(150).fill("r");
    const json = JSON.stringify({ reminded });
    const res = parseExtras(json);
    expect(res.reminded.length).toBe(100);
    expect(res.reminded[0]).toBe("r");
  });
});

describe("nextWeek", () => {
  it("adds 7 days", () => {
    const at = new Date(2026, 10, 30, 12, 0).getTime();
    const now = new Date(2026, 10, 30, 12, 1).getTime();
    const res = nextWeek(at, now);
    expect(res).toBe(new Date(2026, 11, 7, 12, 0).getTime());
  });

  it("adds multiple weeks if needed", () => {
    const at = new Date(2026, 10, 2, 12, 0).getTime();
    const now = new Date(2026, 10, 30, 13, 0).getTime();
    const res = nextWeek(at, now);
    expect(res).toBe(new Date(2026, 11, 7, 12, 0).getTime());
  });
});

describe("templateSlot", () => {
  it("finds next slot", () => {
    const template = { id: "t", name: "n", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: {} };
    const now = new Date(2026, 11, 3, 13, 0).getTime(); // Thursday
    const res = templateSlot(template, now);
    expect(res).toBe(new Date(2026, 11, 4, 12, 0).getTime()); // Friday
  });

  it("wraps to next week if time passed", () => {
    const template = { id: "t", name: "n", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: {} };
    const now = new Date(2026, 11, 4, 12, 0).getTime(); // Friday 12:00
    const res = templateSlot(template, now);
    expect(res).toBe(new Date(2026, 11, 11, 12, 0).getTime()); // Next Friday
  });
});

describe("dueReminders", () => {
  it("returns empty for no templates", () => {
    expect(dueReminders(emptyExtras(), [], Date.now())).toEqual([]);
  });

  it("returns due reminder", () => {
    const template = { id: "t", name: "n", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: {} };
    const extras = { items: {}, templates: [template], reminded: [] };
    const now = new Date(2026, 11, 4, 11, 0).getTime(); // Friday 11:00
    const slot = new Date(2026, 11, 4, 12, 0).getTime();
    const res = dueReminders(extras, [], now);
    expect(res).toEqual([{ templateId: "t", name: "n", slot, key: `t:${slot}` }]);
  });

  it("skips if already reminded", () => {
    const template = { id: "t", name: "n", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: {} };
    const slot = new Date(2026, 11, 4, 12, 0).getTime();
    const extras = { items: {}, templates: [template], reminded: [`t:${slot}`] };
    const now = new Date(2026, 11, 4, 11, 0).getTime();
    const res = dueReminders(extras, [], now);
    expect(res).toEqual([]);
  });

  it("skips if job conflict", () => {
    const template = { id: "t", name: "n", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: {} };
    const slot = new Date(2026, 11, 4, 12, 0).getTime();
    const extras = { items: {}, templates: [template], reminded: [] };
    const jobs = [{ at: slot, status: "scheduled" }];
    const now = new Date(2026, 11, 4, 11, 0).getTime();
    const res = dueReminders(extras, jobs, now);
    expect(res).toEqual([]);
  });

  it("skips if too far in future", () => {
    const template = { id: "t", name: "n", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: {} };
    const extras = { items: {}, templates: [template], reminded: [] };
    const now = new Date(2026, 11, 1, 11, 0).getTime(); // Monday
    const res = dueReminders(extras, [], now);
    expect(res).toEqual([]);
  });

  it("covers slot for non-missed statuses", () => {
    const template = { id: "t", name: "n", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: {} };
    const extras = { items: {}, templates: [template], reminded: [] };
    const now = new Date(2026, 11, 4, 11, 0).getTime();
    const slot = new Date(2026, 11, 4, 12, 0).getTime();
    
    const statuses = ["scheduled", "posting", "sharing", "shared", "needsYou"];
    for (const status of statuses) {
      const jobs = [{ at: slot, status }];
      const res = dueReminders(extras, jobs, now);
      expect(res).toEqual([]);
    }
  });

  it("fires reminder for missed status", () => {
    const template = { id: "t", name: "n", weekday: 5, time: "12:00", audience: "story" as const, highlight: "", options: {} };
    const extras = { items: {}, templates: [template], reminded: [] };
    const now = new Date(2026, 11, 4, 11, 0).getTime();
    const slot = new Date(2026, 11, 4, 12, 0).getTime();
    const jobs = [{ at: slot, status: "missed" }];
    const res = dueReminders(extras, jobs, now);
    expect(res).toEqual([{ templateId: "t", name: "n", slot, key: `t:${slot}` }]);
  });
});

describe("plannedAt", () => {
  it("keeps numeric plannedAt in parseExtras and extraFor", () => {
    const json = JSON.stringify({
      items: {
        "1": { repeat: false, repeated: false, project: null, rehearsal: null, plannedAt: 12345 },
      },
    });
    const res = parseExtras(json);
    expect(res.items["1"].plannedAt).toBe(12345);
    
    const extra = extraFor(res, "1");
    expect(extra.plannedAt).toBe(12345);
  });

  it("drops string plannedAt in parseExtras", () => {
    const json = JSON.stringify({
      items: {
        "1": { repeat: false, repeated: false, project: null, rehearsal: null, plannedAt: "12345" },
      },
    });
    const res = parseExtras(json);
    expect(res.items["1"].plannedAt).toBeUndefined();
    expect("plannedAt" in res.items["1"]).toBe(false);
    
    const extra = extraFor(res, "1");
    expect("plannedAt" in extra).toBe(false);
  });
});
