import { describe, it, expect } from "vitest";
import { planKeepTime } from "@/lib/chat/keepTime";

const words = "so this is a bag of carbon from your litter box. more".split(" ").map((text, i) => ({ text, start: 30 + i, end: 30.8 + i }));
const ctx = { total: 100, must: null, hasMusic: false, toSec: (v: unknown) => Number(v), clock: (t: number) => String(Math.round(t)) };
const entry = { keep: [{ from: 28, to: 50, quote: "This is a bag of carbon from your litter box." }] };

describe("planKeepTime quoted", () => {
  it("snaps to quoted words", () => {
    const r = planKeepTime(entry, { ...ctx, words });
    if (!("change" in r)) throw new Error("refused");
    const ranges = (r.change as { ranges: { from: number; to: number }[] }).ranges;
    expect(ranges[0].from).toBe(0);
    expect(ranges[0].to).toBeCloseTo(30.95);
    expect(ranges[1].from).toBeCloseTo(40.88);
    expect(r.change.summary).toContain("cut on the words you quoted");
  });

  it("does not snap without words", () => {
    const r = planKeepTime(entry, ctx);
    if (!("change" in r)) throw new Error("refused");
    const ranges = (r.change as { ranges: { from: number; to: number }[] }).ranges;
    expect(ranges[0].to).toBe(28);
    expect(r.change.summary).not.toContain("quoted");
  });
});
