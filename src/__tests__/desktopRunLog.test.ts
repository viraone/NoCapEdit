import { describe, expect, it } from "vitest";
import { addToLog, runText } from "../../desktop/lib/runLog.mjs";

const base = new Date(2026, 11, 2, 8, 30, 1).getTime();

const exampleRun = {
  kind: "story" as const,
  id: "ab12",
  name: "12-04 reel",
  startedAt: base,
  endedAt: base + 115_000,
  steps: [
    { at: base, label: "Checking the emulator" },
    { at: base + 12_000, label: "Adding the song" },
  ],
  ok: false,
  why: "Not shared.",
  details: ["Link sticker: x", "No song."],
};

describe("runText", () => {
  it("writes the example entry exactly", () => {
    const expected =
      '=== 2026-12-02 08:30:01 story "12-04 reel" (ab12): NOT done\n' +
      "  +0s Checking the emulator\n" +
      "  +12s Adding the song\n" +
      "  ended after 115s\n" +
      "  why: Not shared.\n" +
      "  - Link sticker: x\n" +
      "  - No song.\n";
    expect(runText(exampleRun)).toBe(expected);
  });

  it("ends the first line in ': done' when ok is true", () => {
    const text = runText({ ...exampleRun, ok: true });
    expect(text.startsWith('=== 2026-12-02 08:30:01 story "12-04 reel" (ab12): done\n')).toBe(true);
  });

  it("omits the why line when why is empty", () => {
    const text = runText({ ...exampleRun, why: "" });
    expect(text).not.toContain("why:");
  });

  it("collapses newlines inside a detail into one space", () => {
    const text = runText({ ...exampleRun, details: ["a\nb   c"] });
    expect(text).toContain("  - a b c\n");
    expect(text).not.toContain("a\nb");
  });
});

describe("addToLog", () => {
  const e1 = "=== one\n";
  const e2 = "=== two\n";
  const e3 = "=== three\n";

  it("appends an entry to an empty log", () => {
    expect(addToLog("", e1)).toBe(e1);
  });

  it("appends an entry to a non-empty log", () => {
    expect(addToLog(e1, e2)).toBe(e1 + e2);
  });

  it("drops whole oldest entries until the log fits", () => {
    const log = e1 + e2;
    const result = addToLog(log, e3, e2.length + e3.length);
    expect(result).toBe(e2 + e3);
  });

  it("keeps an oversized newest entry whole", () => {
    const big = "=== big\n" + "x".repeat(100) + "\n";
    const result = addToLog(e1, big, 10);
    expect(result).toBe(big);
  });
});
