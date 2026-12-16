import { describe, it, expect } from "vitest";
import { reelItems, moveKey, reelSeconds, reelPlan } from "../lib/coach/reelOrder";
import type { ReelSection, ReelExtra } from "../lib/coach/reelOrder";

describe("reelItems", () => {
  it("default list follows order with sections", () => {
    const sections: ReelSection[] = [
      { start: 10, end: 20, words: "a" },
      { start: 30, end: 40, words: "b" },
      { start: 50, end: 60, words: "c" },
    ];
    const names = ["Opening", "How it works", "Ending"];
    const order = [1, 0, 2];
    const items = reelItems(sections, names, order, [], null);
    expect(items.map(i => i.key)).toEqual(["s1", "s0", "s2"]);
    expect(items[0].name).toBe("How it works");
    expect(items[0].added).toBe(false);
  });

  it("extra after section appears right after it", () => {
    const sections: ReelSection[] = [
      { start: 10, end: 20, words: "a" },
      { start: 30, end: 40, words: "b" },
      { start: 50, end: 60, words: "c" },
    ];
    const names = ["Opening", "How it works", "Ending"];
    const order = [1, 0, 2];
    const extras: ReelExtra[] = [{ key: "x", after: 1, start: 70, end: 76, words: "x" }];
    const items = reelItems(sections, names, order, extras, null);
    expect(items.map(i => i.key)).toEqual(["s1", "ax", "s0", "s2"]);
    expect(items[1].name).toBe("How it works, added");
    expect(items[1].added).toBe(true);
  });

  it("extra left out when more than half overlaps a section", () => {
    const sections: ReelSection[] = [
      { start: 10, end: 20, words: "a" },
    ];
    const names = ["Opening"];
    const order = [0];
    const extras: ReelExtra[] = [{ key: "x", after: 0, start: 15, end: 25, words: "x" }];
    const items = reelItems(sections, names, order, extras, null);
    expect(items.map(i => i.key)).toEqual(["s0"]);
  });

  it("saved order with missing items", () => {
    const sections: ReelSection[] = [
      { start: 10, end: 20, words: "a" },
      { start: 30, end: 40, words: "b" },
      { start: 50, end: 60, words: "c" },
    ];
    const names = ["Opening", "How it works", "Ending"];
    const order = [1, 0, 2];
    const extras: ReelExtra[] = [{ key: "x", after: 1, start: 70, end: 76, words: "x" }];
    const saved = ["s2", "s0"];
    const items = reelItems(sections, names, order, extras, saved);
    expect(items.map(i => i.key)).toEqual(["s1", "ax", "s2", "s0"]);
  });

  it("unknown keys in saved are ignored", () => {
    const sections: ReelSection[] = [
      { start: 10, end: 20, words: "a" },
    ];
    const names = ["Opening"];
    const order = [0];
    const items = reelItems(sections, names, order, [], ["zzz"]);
    expect(items.map(i => i.key)).toEqual(["s0"]);
  });
});

describe("moveKey", () => {
  it("moves a key and does not mutate input", () => {
    const keys = ["a", "b", "c", "d"];
    const result = moveKey(keys, 0, 2);
    expect(result).toEqual(["b", "c", "a", "d"]);
    expect(keys).toEqual(["a", "b", "c", "d"]);
  });

  it("clamps to within bounds", () => {
    const keys = ["a", "b", "c"];
    expect(moveKey(keys, 0, 10)).toEqual(["b", "c", "a"]);
    expect(moveKey(keys, 2, -5)).toEqual(["c", "a", "b"]);
  });
});

describe("reelSeconds", () => {
  it("sums part lengths", () => {
    const items = [
      { key: "s0", name: "a", added: false, words: "", start: 0, end: 10 },
      { key: "s1", name: "b", added: false, words: "", start: 20, end: 25 },
    ];
    expect(reelSeconds(items)).toBe(15);
  });
});

describe("reelPlan", () => {
  it("sorts parts by start and sequences by item position", () => {
    const items = [
      { key: "s1", name: "b", added: false, words: "", start: 50, end: 60 },
      { key: "s0", name: "a", added: false, words: "", start: 10, end: 20 },
    ];
    const plan = reelPlan(items);
    expect(plan.parts).toEqual([
      { start: 10, end: 20 },
      { start: 50, end: 60 },
    ]);
    expect(plan.sequence).toEqual([1, 0]);
  });

  it("removes overlaps by shifting start", () => {
    const items = [
      { key: "a", name: "a", added: false, words: "", start: 10, end: 20 },
      { key: "b", name: "b", added: false, words: "", start: 18, end: 25 },
    ];
    const plan = reelPlan(items);
    expect(plan.parts).toEqual([
      { start: 10, end: 20 },
      { start: 20, end: 25 },
    ]);
  });

  it("drops ranges shorter than 0.3 after overlap removal", () => {
    const items = [
      { key: "a", name: "a", added: false, words: "", start: 10, end: 20 },
      { key: "b", name: "b", added: false, words: "", start: 19.9, end: 20.1 },
    ];
    const plan = reelPlan(items);
    expect(plan.parts).toEqual([{ start: 10, end: 20 }]);
  });
});
