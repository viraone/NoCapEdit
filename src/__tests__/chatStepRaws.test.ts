import { describe, expect, it } from "vitest";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { rawsForChanges } from "@/lib/chat/stepRaws";

function makeSolo(map: Map<Record<string, unknown>, readonly PlannedChange[]>) {
  return (entry: Record<string, unknown>): readonly PlannedChange[] => {
    return map.get(entry) ?? [];
  };
}

describe("rawsForChanges", () => {
  it("a. planned type differs from raw type", () => {
    const e1 = { type: "cut_time", from: "0:10", to: "0:20" };
    const e2 = { type: "cut_time", from: "0:30", to: "0:40" };
    const cutA = { type: "cut_words", summary: "Cut A", ranges: [] } as PlannedChange;
    const cutB = { type: "cut_words", summary: "Cut B", ranges: [] } as PlannedChange;
    const soloMap = new Map<Record<string, unknown>, readonly PlannedChange[]>([
      [e1, [cutA]],
      [e2, [cutB]],
    ]);
    const solo = makeSolo(soloMap);
    const result = rawsForChanges([cutA, cutB], [e1, e2], solo);
    expect(result[0]).toBe(e1);
    expect(result[1]).toBe(e2);
  });

  it("b. an earlier entry of the same type was refused", () => {
    const e1 = { type: "cut_time", from: "0:10", to: "0:20" };
    const e2 = { type: "cut_time", from: "0:30", to: "0:40" };
    const cutB = { type: "cut_words", summary: "Cut B", ranges: [] } as PlannedChange;
    const soloMap = new Map<Record<string, unknown>, readonly PlannedChange[]>([
      [e1, []],
      [e2, [cutB]],
    ]);
    const solo = makeSolo(soloMap);
    const result = rawsForChanges([cutB], [e1, e2], solo);
    expect(result[0]).toBe(e2);
  });

  it("c. one entry, two changes", () => {
    const e1 = { type: "fix_caption" };
    const f1 = { type: "fix_caption", summary: "F1", cueId: "c1", from: "a", to: "b" } as PlannedChange;
    const f2 = { type: "fix_caption", summary: "F2", cueId: "c2", from: "c", to: "d" } as PlannedChange;
    const soloMap = new Map<Record<string, unknown>, readonly PlannedChange[]>([
      [e1, [f1, f2]],
    ]);
    const solo = makeSolo(soloMap);
    const result = rawsForChanges([f1, f2], [e1], solo);
    expect(result[0]).toBe(e1);
    expect(result[1]).toBe(e1);
  });

  it("d. summary differs between joint plan and solo plan (rule 2)", () => {
    const e1 = { type: "cut_start", seconds: 2 };
    const soloChange = { type: "cut_start", summary: "Cut the first 2 seconds", seconds: 2 } as PlannedChange;
    const change = { type: "cut_start", summary: "Different words", seconds: 2 } as PlannedChange;
    const soloMap = new Map<Record<string, unknown>, readonly PlannedChange[]>([
      [e1, [soloChange]],
    ]);
    const solo = makeSolo(soloMap);
    const result = rawsForChanges([change], [e1], solo);
    expect(result[0]).toBe(e1);
  });

  it("e. nothing matches", () => {
    const e1 = { type: "cut_time" };
    const change = { type: "cut_start", summary: "X", seconds: 1 } as PlannedChange;
    const soloMap = new Map<Record<string, unknown>, readonly PlannedChange[]>([
      [e1, []],
    ]);
    const solo = makeSolo(soloMap);
    const result = rawsForChanges([change], [e1], solo);
    expect(result[0]).toEqual({});
  });

  it("f. solo is called at most once per entry; null/string entries skipped", () => {
    const e1 = { type: "cut_words", summary: "Cut", ranges: [] };
    const e2 = { type: "cut_words", summary: "Cut", ranges: [] };
    const cut = { type: "cut_words", summary: "Cut", ranges: [] } as PlannedChange;
    let callCount = 0;
    const solo = (entry: Record<string, unknown>): readonly PlannedChange[] => {
      callCount++;
      if (entry === e1 || entry === e2) {
        return [cut];
      }
      return [];
    };
    const entries: unknown[] = [null, "string", e1, e2];
    const result = rawsForChanges([cut, cut], entries, solo);
    expect(result[0]).toBe(e1);
    expect(result[1]).toBe(e2);
    expect(callCount).toBe(2);
  });

  it("g. solo that throws is treated as []", () => {
    const e1 = { type: "cut_start", seconds: 1 };
    const change = { type: "cut_start", summary: "X", seconds: 1 } as PlannedChange;
    const throwingSolo = (): readonly PlannedChange[] => {
      throw new Error("fail");
    };
    const result1 = rawsForChanges([change], [e1], throwingSolo);
    expect(result1[0]).toBe(e1);

    const e2 = { type: "cut_time" };
    const result2 = rawsForChanges([change], [e2], throwingSolo);
    expect(result2[0]).toEqual({});
  });

  it("h. two identical-looking entries", () => {
    const e1 = { type: "cut_words", summary: "Cut", ranges: [] };
    const e2 = { type: "cut_words", summary: "Cut", ranges: [] };
    const cut = { type: "cut_words", summary: "Cut", ranges: [] } as PlannedChange;
    const soloMap = new Map<Record<string, unknown>, readonly PlannedChange[]>([
      [e1, [cut]],
      [e2, [cut]],
    ]);
    const solo = makeSolo(soloMap);
    const result = rawsForChanges([cut, cut], [e1, e2], solo);
    expect(result[0]).toBe(e1);
    expect(result[1]).toBe(e2);
  });
});

