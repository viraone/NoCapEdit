import { describe, it, expect } from "vitest";
import { settleTeaser } from "@/lib/chat/settleTeaser";
import type { PlannedChange } from "@/lib/chat/changeTypes";

describe("settleTeaser", () => {
  it("keeps open_with_laugh when its own part is usable", () => {
    const changes: PlannedChange[] = [
      { type: "open_with_laugh", summary: "Open with laugh", from: 10, to: 13 },
    ];
    const laughs = [{ start: 10, end: 12, score: 5 }];
    const result = settleTeaser(changes, laughs);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].type).toBe("open_with_laugh");
    expect(result.changes[0]).toMatchObject({ from: 10, to: 13 });
    expect(result.refused).toHaveLength(0);
  });

  it("swaps to another laugh when own part is cut away", () => {
    // cut_words removes 9-13, so the open_with_laugh part 10-12 overlaps heavily
    const changes: PlannedChange[] = [
      { type: "cut_words", summary: "Cut words", ranges: [{ from: 9, to: 13 }] },
      { type: "open_with_laugh", summary: "Open with laugh", from: 10, to: 12 },
    ];
    const laughs = [
      { start: 10, end: 12, score: 5 },
      { start: 20, end: 22, score: 8 },
    ];
    const result = settleTeaser(changes, laughs);
    expect(result.changes).toHaveLength(2);
    const owl = result.changes.find((c) => c.type === "open_with_laugh");
    expect(owl).toBeDefined();
    expect(owl!.type).toBe("open_with_laugh");
    if (owl!.type === "open_with_laugh") {
      // Laugh at 20: from = max(0, 20-3.5)=16.5, to=21.2
      expect(owl!.from).toBeCloseTo(16.5);
      expect(owl!.to).toBeCloseTo(21.2);
      expect(owl!.summary).toContain("0:20");
    }
    expect(result.refused).toHaveLength(0);
  });

  it("drops open_with_laugh when no laugh is usable", () => {
    // Everything is cut away
    const changes: PlannedChange[] = [
      { type: "cut_words", summary: "Cut words", ranges: [{ from: 0, to: 100 }] },
      { type: "open_with_laugh", summary: "Open with laugh", from: 10, to: 12 },
    ];
    const laughs = [
      { start: 10, end: 12, score: 5 },
      { start: 20, end: 22, score: 8 },
    ];
    const result = settleTeaser(changes, laughs);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].type).toBe("cut_words");
    expect(result.refused).toHaveLength(1);
    expect(result.refused[0]).toBe(
      "No laugh in the part being kept can be moved to the front, so the opening stays as it is.",
    );
  });

  it("keeps open_with_laugh when small cuts are inside it", () => {
    // Part 6.5-11.2 (length 4.7). Cut 6.4-6.7 overlaps 0.3s. Remaining 4.4s >= 2.5s.
    const changes: PlannedChange[] = [
      { type: "cut_words", summary: "Cut words", ranges: [{ from: 6.4, to: 6.7 }] },
      { type: "open_with_laugh", summary: "Open with laugh", from: 6.5, to: 11.2 },
    ];
    const laughs = [{ start: 8, end: 9, score: 5 }];
    const result = settleTeaser(changes, laughs);
    expect(result.changes).toHaveLength(2);
    expect(result.changes[1].type).toBe("open_with_laugh");
    expect(result.changes[1]).toMatchObject({ from: 6.5, to: 11.2 });
    expect(result.refused).toHaveLength(0);
  });

  it("keeps open_with_laugh when small cuts are inside it (middle)", () => {
    // Part 6.5-11.2 (length 4.7). Cut 8-8.4 overlaps 0.4s. Remaining 4.3s >= 2.5s.
    const changes: PlannedChange[] = [
      { type: "cut_words", summary: "Cut words", ranges: [{ from: 8, to: 8.4 }] },
      { type: "open_with_laugh", summary: "Open with laugh", from: 6.5, to: 11.2 },
    ];
    const laughs = [{ start: 8, end: 9, score: 5 }];
    const result = settleTeaser(changes, laughs);
    expect(result.changes).toHaveLength(2);
    expect(result.changes[1].type).toBe("open_with_laugh");
    expect(result.changes[1]).toMatchObject({ from: 6.5, to: 11.2 });
    expect(result.refused).toHaveLength(0);
  });

  it("drops open_with_laugh when too much is cut inside it", () => {
    // Part 6.5-11.2 (length 4.7). Cut 8-11.2 overlaps 3.2s. Remaining 1.5s < 2.5s.
    // Alternative laugh at 8 gives part 4.5-9.2 (length 4.7). Cut 4.5-7 overlaps 2.5s. Remaining 2.2s < 2.5s.
    const changes: PlannedChange[] = [
      { type: "cut_words", summary: "Cut words", ranges: [{ from: 8, to: 11.2 }, { from: 4.5, to: 7 }] },
      { type: "open_with_laugh", summary: "Open with laugh", from: 6.5, to: 11.2 },
    ];
    const laughs = [{ start: 8, end: 9, score: 5 }];
    const result = settleTeaser(changes, laughs);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].type).toBe("cut_words");
    expect(result.refused).toHaveLength(1);
  });

  it("drops open_with_laugh when everything is cut", () => {
    // Part 6.5-11.2. Cut 0-20 covers it all.
    const changes: PlannedChange[] = [
      { type: "cut_words", summary: "Cut words", ranges: [{ from: 0, to: 20 }] },
      { type: "open_with_laugh", summary: "Open with laugh", from: 6.5, to: 11.2 },
    ];
    const laughs = [{ start: 8, end: 9, score: 5 }];
    const result = settleTeaser(changes, laughs);
    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].type).toBe("cut_words");
    expect(result.refused).toHaveLength(1);
  });
});
