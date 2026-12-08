import { describe, it, expect } from "vitest";
import { guardPromise } from "@/lib/chat/promiseGuard";
import type { PlannedChange } from "@/lib/chat/changeTypes";

describe("guardPromise", () => {
  const layouts = [
    { id: "clip1", start: 0, end: 10 },
    { id: "clip2", start: 10, end: 20 },
  ];

  it("drops the piece holding the line and keeps another", () => {
    const line = { start: 5, end: 6 };
    const changes: PlannedChange[] = [
      { type: "remove_piece", summary: "remove 1", clipId: "clip1" },
      { type: "remove_piece", summary: "remove 2", clipId: "clip2" },
    ];

    const result = guardPromise(changes, layouts, line);

    expect(result.changes).toHaveLength(1);
    expect(result.changes[0].summary).toBe("remove 2");
    expect(result.refused).toHaveLength(1);
    expect(result.refused[0]).toContain("0:05.0");
  });

  it("drops a front trim over the line", () => {
    const line = { start: 1, end: 2 };
    // Trim 2 seconds from front of clip1 (0-10). Cut part is 0-2.
    // Line 1-2 overlaps 1-2 (1s > 0.3s). Should drop.
    const changes: PlannedChange[] = [
      { type: "trim_piece", summary: "trim front", clipId: "clip1", start: 2, end: 0 },
    ];

    const result = guardPromise(changes, layouts, line);

    expect(result.changes).toHaveLength(0);
    expect(result.refused).toHaveLength(1);
  });

  it("keeps all and returns a different array when line is null", () => {
    const changes: PlannedChange[] = [
      { type: "remove_piece", summary: "remove 1", clipId: "clip1" },
    ];

    const result = guardPromise(changes, layouts, null);

    expect(result.changes).toHaveLength(1);
    expect(result.changes).not.toBe(changes);
    expect(result.refused).toHaveLength(0);
  });

  it("drops a piece that overlaps the end of the line by more than 0.3s", () => {
    const line = { start: 5, end: 11 };
    // Clip2 is 10-20. Overlap is 10-11 (1s > 0.3s).
    const changes: PlannedChange[] = [
      { type: "remove_piece", summary: "remove 2", clipId: "clip2" },
    ];

    const result = guardPromise(changes, layouts, line);

    expect(result.changes).toHaveLength(0);
    expect(result.refused).toHaveLength(1);
  });
});
