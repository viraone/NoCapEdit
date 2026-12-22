import { describe, expect, it } from "vitest";
import {
  NOTHING_TO_DO_REASONS,
  doneHeader,
  formatDoneMessage,
  isNothingToDo,
  type StepResult,
} from "@/lib/chat/runPlanAction";

describe("isNothingToDo", () => {
  it("is true for each reason in NOTHING_TO_DO_REASONS", () => {
    for (const reason of NOTHING_TO_DO_REASONS) {
      expect(isNothingToDo(reason)).toBe(true);
    }
  });

  it("is false for undefined, empty string and other strings", () => {
    expect(isNothingToDo(undefined)).toBe(false);
    expect(isNothingToDo("")).toBe(false);
    expect(isNothingToDo("Stopped.")).toBe(false);
  });
});

describe("doneHeader and formatDoneMessage", () => {
  it("reports a nothing-to-do step separately from failures", () => {
    const results: StepResult[] = [
      { summary: "Make captions", ok: true },
      { summary: "Keep only 4 parts", ok: true },
      {
        summary: "Cut ums and uhs",
        ok: false,
        nothing: true,
        reason: "I found no ums or uhs in the captions.",
      },
      { summary: "Shorten long pauses", ok: true },
    ];

    expect(doneHeader(results, [], false)).toBe("Done (3 steps)");
    expect(formatDoneMessage(results, [], false)).toBe(
      "Done (3 steps).\n\nDone:\n- Make captions\n- Keep only 4 parts\n- Shorten long pauses\n\nNothing to do:\n- Cut ums and uhs: I found no ums or uhs in the captions.\n\nPress Undo to take it all back."
    );
  });

  it("shows both Nothing to do and Not done sections", () => {
    const results: StepResult[] = [
      { summary: "Make captions", ok: true },
      { summary: "Cut ums and uhs", ok: false, reason: "Stopped." },
      {
        summary: "Shorten long pauses",
        ok: false,
        nothing: true,
        reason: "I found no long pauses.",
      },
    ];

    expect(doneHeader(results, [], false)).toBe("Done (1 of 2 steps)");
    const msg = formatDoneMessage(results, [], false);
    expect(msg).toContain("Nothing to do:");
    expect(msg).toContain("Not done:");
    expect(msg).toContain("- Cut ums and uhs: Stopped.");
    expect(msg).toContain("- Shorten long pauses: I found no long pauses.");
    const notDoneSection = msg.split("Not done:")[1];
    expect(notDoneSection).toContain("Cut ums and uhs");
    expect(notDoneSection).not.toContain("Shorten long pauses");
  });

  it("reports Nothing to change when only nothing results", () => {
    const results: StepResult[] = [
      {
        summary: "Cut ums and uhs",
        ok: false,
        nothing: true,
        reason: "I found no ums or uhs in the captions.",
      },
    ];

    expect(doneHeader(results, [], false)).toBe("Nothing to change");
    const msg = formatDoneMessage(results, [], false);
    expect(msg).not.toContain("Press Undo");
  });

  it("keeps old behaviour when no nothing flag is set", () => {
    const mixed: StepResult[] = [
      { summary: "A", ok: true },
      { summary: "B", ok: true },
      { summary: "C", ok: false, reason: "Stopped." },
    ];
    expect(doneHeader(mixed, [], false)).toBe("Done (2 of 3 steps)");

    const allOk: StepResult[] = [
      { summary: "A", ok: true },
      { summary: "B", ok: true },
    ];
    expect(doneHeader(allOk, [], false)).toBe("Done (2 steps)");

    const oneOk: StepResult[] = [{ summary: "A", ok: true }];
    expect(doneHeader(oneOk, [], false)).toBe("Done (1 step)");

    const onlyFailed: StepResult[] = [{ summary: "A", ok: false, reason: "Stopped." }];
    expect(doneHeader(onlyFailed, [], false)).toBe("Nothing was changed");

    const stoppedResults: StepResult[] = [
      { summary: "A", ok: true },
      { summary: "B", ok: false, reason: "Stopped." },
      { summary: "C", ok: false, reason: "Stopped." },
    ];
    expect(doneHeader(stoppedResults, [], true)).toBe("Stopped (1 of 3 steps done)");
  });
});
