import { describe, it, expect } from "vitest";
import { coachEntry, appendCoachLog } from "../../desktop/lib/coachLog.mjs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

describe("coachEntry", () => {
  it("formats a normal pick", () => {
    const entry = coachEntry({
      at: 1700000000000,
      pictures: 2,
      min: 5,
      max: 10,
      lines: 3,
      notes: ["note one", "note two"],
      first: {
        pieces: [
          { start: 1, end: 2, label: "Intro", words: "Hello world" },
          { start: 3, end: 4, words: "No label here" },
        ],
      },
      result: {
        pieces: [
          { start: 5, end: 6, label: "Outro", words: "Goodbye" },
        ],
        missing: [{ name: "Proof", reason: "none" }],
      },
    });
    expect(entry).toContain("=== ");
    expect(entry).toContain("pick: 3 lines, 5-10 s, picture notes: 2 ===");
    expect(entry).toContain("first pick:");
    expect(entry).toContain("  1s at 1s Intro Hello world");
    expect(entry).toContain("  1s at 3s - No label here");
    expect(entry).toContain("- note one");
    expect(entry).toContain("- note two");
    expect(entry).toContain("result:");
    expect(entry).toContain("  1s at 5s Outro Goodbye");
    expect(entry).toContain("missing: Proof:none");
    expect(entry.endsWith("\n")).toBe(true);
  });

  it("formats a failed pick", () => {
    const entry = coachEntry({
      at: 1700000000000,
      pictures: 0,
      min: 5,
      max: 10,
      lines: 1,
      notes: [],
      first: undefined,
      result: { why: "timeout" },
    });
    expect(entry).toContain("picture notes: none ===");
    expect(entry).toContain("first pick: none");
    expect(entry).toContain("failed: timeout");
    expect(entry.endsWith("\n")).toBe(true);
  });

  it("formats a successful pick with why", () => {
    const entry = coachEntry({
      at: 1700000000000,
      pictures: 0,
      min: 5,
      max: 10,
      lines: 1,
      notes: [],
      first: undefined,
      result: { why: "good cut", pieces: [{ start: 0, end: 5, words: "Hi." }] },
    });
    expect(entry).toContain("result:");
    expect(entry).not.toContain("failed:");
  });
});

describe("appendCoachLog", () => {
  it("trims the file and keeps it starting with === ", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "coach-"));
    const file = path.join(dir, "log.txt");
    try {
      const bigEntry = coachEntry({
        at: 1700000000000,
        pictures: 1,
        min: 1,
        max: 2,
        lines: 1,
        notes: ["a".repeat(1000)],
        first: undefined,
        result: { why: "x" },
      });
      // Write enough to exceed maxBytes
      for (let i = 0; i < 10; i++) {
        await appendCoachLog(file, bigEntry, 5000);
      }
      const content = await readFile(file, "utf8");
      expect(content.startsWith("=== ")).toBe(true);
      expect(content.length).toBeLessThanOrEqual(5000 + bigEntry.length);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
