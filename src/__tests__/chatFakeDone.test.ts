import { describe, expect, it } from "vitest";
import { withoutFakeDone } from "@/lib/chat/fakeDone";
import { formatDoneMessage, type StepResult } from "@/lib/chat/runPlanAction";

describe("withoutFakeDone", () => {
  it("strips the example fake result", () => {
    const input =
      "These edits will trim the start and fix the two caption typos.\n\nDone (8 steps).\n\nDone:\n- Cut 1.5 seconds off the start\n- Cut 0:04.50 to 0:05.90\n\nPress Undo to take it all back.";
    expect(withoutFakeDone(input)).toBe(
      "These edits will trim the start and fix the two caption typos."
    );
  });

  it("removes the app's own done message (not stopped)", () => {
    const results: StepResult[] = [
      { summary: "Cut 0:10 to 0:20", ok: true },
      {
        summary: "Cut ums and uhs",
        ok: false,
        reason: "I found no ums or uhs in the captions.",
        nothing: true,
      },
      { summary: "Zoom in", ok: false, reason: "No such piece." },
    ];
    const input = "I will do that.\n\n" + formatDoneMessage(results, [], false);
    expect(withoutFakeDone(input)).toBe("I will do that.");
  });

  it("removes the app's own done message (stopped)", () => {
    const results: StepResult[] = [{ summary: "Cut", ok: true }];
    const input = "I will do that.\n\n" + formatDoneMessage(results, [], true);
    expect(withoutFakeDone(input)).toBe("I will do that.");
  });

  it("returns fallback when only fake result remains", () => {
    const input =
      "Done (2 steps).\n\nDone:\n- A\n- B\n\nPress Undo to take it all back.";
    expect(withoutFakeDone(input)).toBe("Here is the plan.");
  });

  it("leaves ordinary text untouched", () => {
    const input = "Done. I suggest two cuts:\n- the intro\n- the pause at 0:12";
    expect(withoutFakeDone(input)).toBe(input);
  });

  it("leaves 'I am done with the intro (2 steps were needed)' untouched", () => {
    const input = "I am done with the intro (2 steps were needed)";
    expect(withoutFakeDone(input)).toBe(input);
  });

  it("returns empty string for empty input", () => {
    expect(withoutFakeDone("")).toBe("");
  });
});
