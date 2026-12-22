import { describe, expect, it } from "vitest";
import { planKeepTime } from "@/lib/chat/keepTime";

const toSec = (v: unknown): number | null => {
  if (typeof v === "number") {
    return Number.isFinite(v) ? v : null;
  }
  if (typeof v !== "string") {
    return null;
  }
  const m = /^(\d+):(\d{1,2})(?:\.(\d+))?$/.exec(v);
  if (!m) {
    return null;
  }
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + (m[3] ? parseFloat("0." + m[3]) : 0);
};

const clock = (t: number): string => {
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
};

const ctx = (over: Partial<{ total: number; must: { start: number; end: number } | null; hasMusic: boolean }> = {}) => ({
  total: 461.3,
  must: null,
  hasMusic: false,
  toSec,
  clock,
  ...over,
});

describe("planKeepTime", () => {
  it("turns the real request into cut ranges", () => {
    const entry = {
      type: "keep_time",
      keep: [
        { from: "00:50", to: "00:56" },
        { from: "01:46", to: "01:52" },
        { from: "03:23", to: "03:35" },
        { from: "07:02", to: "07:09" },
      ],
    };
    const res = planKeepTime(entry, ctx());
    if (!("change" in res)) {
      throw new Error("refused");
    }
    expect(res.change.type).toBe("fit_length");
    if (res.change.type !== "fit_length") {
      throw new Error("wrong type");
    }
    expect(res.change.ranges).toEqual([
      { from: 0, to: 50 },
      { from: 56, to: 106 },
      { from: 112, to: 203 },
      { from: 215, to: 422 },
      { from: 429, to: 461.3 },
    ]);
    expect(res.change.summary).toBe(
      "Keep only 4 parts: 0:50 to 0:56, 1:46 to 1:52, 3:23 to 3:35, 7:02 to 7:09 (about 31 seconds long). Everything else is cut"
    );
  });

  it("sorts parts given out of order", () => {
    const entry = {
      type: "keep_time",
      keep: [
        { from: "07:02", to: "07:09" },
        { from: "03:23", to: "03:35" },
        { from: "00:50", to: "00:56" },
        { from: "01:46", to: "01:52" },
      ],
    };
    const res = planKeepTime(entry, ctx());
    if (!("change" in res)) {
      throw new Error("refused");
    }
    expect(res.change.type).toBe("fit_length");
    if (res.change.type !== "fit_length") {
      throw new Error("wrong type");
    }
    expect(res.change.ranges).toEqual([
      { from: 0, to: 50 },
      { from: 56, to: 106 },
      { from: 112, to: 203 },
      { from: 215, to: 422 },
      { from: 429, to: 461.3 },
    ]);
    expect(res.change.summary).toBe(
      "Keep only 4 parts: 0:50 to 0:56, 1:46 to 1:52, 3:23 to 3:35, 7:02 to 7:09 (about 31 seconds long). Everything else is cut"
    );
  });

  it("notes that music does not move when hasMusic is true", () => {
    const entry = {
      type: "keep_time",
      keep: [{ from: "00:50", to: "00:56" }],
    };
    const res = planKeepTime(entry, ctx({ hasMusic: true }));
    if (!("change" in res)) {
      throw new Error("refused");
    }
    expect(res.change.type).toBe("fit_length");
    if (res.change.type !== "fit_length") {
      throw new Error("wrong type");
    }
    expect(res.change.summary.endsWith("; music does not move with the cut")).toBe(true);
  });

  it("keeps a promise line that is outside every part", () => {
    const entry = {
      type: "keep_time",
      keep: [
        { from: "00:50", to: "00:56" },
        { from: "01:46", to: "01:52" },
        { from: "03:23", to: "03:35" },
        { from: "07:02", to: "07:09" },
      ],
    };
    const res = planKeepTime(entry, ctx({ must: { start: 300, end: 304 } }));
    if (!("change" in res)) {
      throw new Error("refused");
    }
    expect(res.change.type).toBe("fit_length");
    if (res.change.type !== "fit_length") {
      throw new Error("wrong type");
    }
    const overlaps = res.change.ranges.some((r) => r.from < 304 && 300 < r.to);
    expect(overlaps).toBe(false);
    expect(res.change.summary.includes(". Your promise line is kept too")).toBe(true);
  });

  it("does not mention the promise line when it is inside a part", () => {
    const entry = {
      type: "keep_time",
      keep: [{ from: "00:50", to: "00:56" }],
    };
    const res = planKeepTime(entry, ctx({ must: { start: 51, end: 53 } }));
    if (!("change" in res)) {
      throw new Error("refused");
    }
    expect(res.change.type).toBe("fit_length");
    if (res.change.type !== "fit_length") {
      throw new Error("wrong type");
    }
    expect(res.change.summary.includes("promise line")).toBe(false);
  });

  it("refuses malformed keep lists", () => {
    const expected = "Give the parts to keep as times, for example from 0:50 to 0:56.";
    const missing = planKeepTime({ type: "keep_time" }, ctx());
    expect(missing).toEqual({ refused: expected });

    const empty = planKeepTime({ type: "keep_time", keep: [] }, ctx());
    expect(empty).toEqual({ refused: expected });

    const many = planKeepTime(
      {
        type: "keep_time",
        keep: Array.from({ length: 21 }, (_, i) => ({ from: `${i}:00`, to: `${i}:05` })),
      },
      ctx()
    );
    expect(many).toEqual({ refused: expected });

    const bad = planKeepTime({ type: "keep_time", keep: [{ from: "abc", to: "0:56" }] }, ctx());
    expect(bad).toEqual({ refused: expected });
  });

  it("refuses a part whose end is before its start", () => {
    const res = planKeepTime({ type: "keep_time", keep: [{ from: "0:56", to: "0:50" }] }, ctx());
    expect(res).toEqual({ refused: "The end of a part must be after its start." });
  });

  it("refuses a part that starts after the end of the video", () => {
    const res = planKeepTime({ type: "keep_time", keep: [{ from: "9:00", to: "9:05" }] }, ctx());
    expect(res).toEqual({ refused: "That is after the end of the video (7:41)." });
  });

  it("clamps a part that runs past the end", () => {
    const res = planKeepTime({ type: "keep_time", keep: [{ from: "7:02", to: "9:00" }] }, ctx());
    if (!("change" in res)) {
      throw new Error("refused");
    }
    expect(res.change.type).toBe("fit_length");
    if (res.change.type !== "fit_length") {
      throw new Error("wrong type");
    }
    expect(res.change.ranges).toEqual([{ from: 0, to: 422 }]);
  });

  it("refuses when nothing would be cut", () => {
    const res = planKeepTime({ type: "keep_time", keep: [{ from: 0, to: 461.3 }] }, ctx());
    expect(res).toEqual({ refused: "That would not cut anything." });
  });

  it("refuses when less than a second would remain", () => {
    const res = planKeepTime({ type: "keep_time", keep: [{ from: "0:10", to: "0:10.5" }] }, ctx());
    expect(res).toEqual({ refused: "That would leave less than a second of video." });
  });
});
