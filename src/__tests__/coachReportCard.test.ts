import { describe, it, expect } from "vitest";
import { reportCard, isStrong, reportSummary } from "@/lib/coach/reportCard";
import type { ReportInput, Grade } from "@/lib/coach/reportCard";

const baseInput: ReportInput = {
  hook: null,
  flow: null,
  payoff: { promise: null, found: false },
  fit: null,
};

describe("reportCard", () => {
  it("returns 4 grades in order with labels", () => {
    const grades = reportCard(baseInput);
    expect(grades.length).toBe(4);
    expect(grades.map((g) => g.key)).toEqual(["hook", "flow", "payoff", "fit"]);
    expect(grades.map((g) => g.label)).toEqual(["Hook", "Flow", "Payoff", "Fit"]);
  });

  it("hook null gives null letter and measuring tip", () => {
    const grades = reportCard(baseInput);
    const hook = grades[0];
    expect(hook.letter).toBeNull();
    expect(hook.tip).toBe("Measuring your opening…");
  });

  it("hook strong gives A and good[0] tip", () => {
    const grades = reportCard({ ...baseInput, hook: { level: "strong", good: ["Great hook"], bad: [] } });
    expect(grades[0].letter).toBe("A");
    expect(grades[0].tip).toBe("Great hook");
  });

  it("hook strong with empty good uses default tip", () => {
    const grades = reportCard({ ...baseInput, hook: { level: "strong", good: [], bad: [] } });
    expect(grades[0].letter).toBe("A");
    expect(grades[0].tip).toBe("Your opening grabs attention.");
  });

  it("hook okay gives B and bad[0] tip", () => {
    const grades = reportCard({ ...baseInput, hook: { level: "okay", good: [], bad: ["Needs work"] } });
    expect(grades[0].letter).toBe("B");
    expect(grades[0].tip).toBe("Needs work");
  });

  it("hook okay with empty bad uses default tip", () => {
    const grades = reportCard({ ...baseInput, hook: { level: "okay", good: [], bad: [] } });
    expect(grades[0].letter).toBe("B");
    expect(grades[0].tip).toBe("Your opening is decent; sharpen it.");
  });

  it("hook weak gives D and bad[0] tip", () => {
    const grades = reportCard({ ...baseInput, hook: { level: "weak", good: [], bad: ["Weak"] } });
    expect(grades[0].letter).toBe("D");
    expect(grades[0].tip).toBe("Weak");
  });

  it("hook weak with empty bad uses default tip", () => {
    const grades = reportCard({ ...baseInput, hook: { level: "weak", good: [], bad: [] } });
    expect(grades[0].letter).toBe("D");
    expect(grades[0].tip).toBe("Your opening needs work.");
  });

  it("flow null gives null letter and measuring tip", () => {
    const grades = reportCard(baseInput);
    expect(grades[1].letter).toBeNull();
    expect(grades[1].tip).toBe("Measuring your sound…");
  });

  it("flow duration 0 gives A", () => {
    const grades = reportCard({ ...baseInput, flow: { riskSeconds: 5, duration: 0, firstWhy: null } });
    expect(grades[1].letter).toBe("A");
    expect(grades[1].tip).toBe("No dead air or still spots found.");
  });

  it("flow share 0 gives A", () => {
    const grades = reportCard({ ...baseInput, flow: { riskSeconds: 0, duration: 10, firstWhy: null } });
    expect(grades[1].letter).toBe("A");
    expect(grades[1].tip).toBe("No dead air or still spots found.");
  });

  it("flow share just under 0.10 gives B", () => {
    const grades = reportCard({ ...baseInput, flow: { riskSeconds: 0.99, duration: 10, firstWhy: null } });
    expect(grades[1].letter).toBe("B");
    expect(grades[1].tip).toBe("Some stretches may lose viewers.");
  });

  it("flow share exactly 0.10 gives C", () => {
    const grades = reportCard({ ...baseInput, flow: { riskSeconds: 1, duration: 10, firstWhy: null } });
    expect(grades[1].letter).toBe("C");
    expect(grades[1].tip).toBe("Some stretches may lose viewers.");
  });

  it("flow share just under 0.25 gives C", () => {
    const grades = reportCard({ ...baseInput, flow: { riskSeconds: 2.49, duration: 10, firstWhy: null } });
    expect(grades[1].letter).toBe("C");
  });

  it("flow share exactly 0.25 gives D", () => {
    const grades = reportCard({ ...baseInput, flow: { riskSeconds: 2.5, duration: 10, firstWhy: null } });
    expect(grades[1].letter).toBe("D");
    expect(grades[1].tip).toBe("Some stretches may lose viewers.");
  });

  it("flow B/C/D uses firstWhy when present", () => {
    const grades = reportCard({ ...baseInput, flow: { riskSeconds: 1, duration: 10, firstWhy: "Silence at 3s" } });
    expect(grades[1].letter).toBe("C");
    expect(grades[1].tip).toBe("Silence at 3s");
  });

  it("payoff null promise gives null letter", () => {
    const grades = reportCard(baseInput);
    expect(grades[2].letter).toBeNull();
    expect(grades[2].tip).toBe("Write your promise to grade the ending.");
  });

  it("payoff blank promise gives null letter", () => {
    const grades = reportCard({ ...baseInput, payoff: { promise: "   ", found: false } });
    expect(grades[2].letter).toBeNull();
    expect(grades[2].tip).toBe("Write your promise to grade the ending.");
  });

  it("payoff found gives A", () => {
    const grades = reportCard({ ...baseInput, payoff: { promise: "See the result", found: true } });
    expect(grades[2].letter).toBe("A");
    expect(grades[2].tip).toBe("The ending delivers on your promise.");
  });

  it("payoff not found gives C", () => {
    const grades = reportCard({ ...baseInput, payoff: { promise: "See the result", found: false } });
    expect(grades[2].letter).toBe("C");
    expect(grades[2].tip).toBe("Your promise does not show up in the captions.");
  });

  it("fit null gives null letter", () => {
    const grades = reportCard(baseInput);
    expect(grades[3].letter).toBeNull();
    expect(grades[3].tip).toBe("Checking your video…");
  });

  it("fit no warn no look gives A", () => {
    const grades = reportCard({ ...baseInput, fit: [{ level: "ok", text: "Fine" }] });
    expect(grades[3].letter).toBe("A");
    expect(grades[3].tip).toBe("Ready for posting.");
  });

  it("fit no warn one look gives B with look text", () => {
    const grades = reportCard({ ...baseInput, fit: [{ level: "look", text: "Check this" }] });
    expect(grades[3].letter).toBe("B");
    expect(grades[3].tip).toBe("Check this");
  });

  it("fit one warn gives C with warn text", () => {
    const grades = reportCard({ ...baseInput, fit: [{ level: "warn", text: "Fix this" }] });
    expect(grades[3].letter).toBe("C");
    expect(grades[3].tip).toBe("Fix this");
  });

  it("fit two warns gives D with first warn text", () => {
    const grades = reportCard({
      ...baseInput,
      fit: [
        { level: "warn", text: "First warn" },
        { level: "warn", text: "Second warn" },
      ],
    });
    expect(grades[3].letter).toBe("D");
    expect(grades[3].tip).toBe("First warn");
  });
});

describe("isStrong", () => {
  it("A is strong", () => {
    expect(isStrong({ key: "hook", label: "Hook", letter: "A", tip: "" })).toBe(true);
  });

  it("B is strong", () => {
    expect(isStrong({ key: "hook", label: "Hook", letter: "B", tip: "" })).toBe(true);
  });

  it("C is not strong", () => {
    expect(isStrong({ key: "hook", label: "Hook", letter: "C", tip: "" })).toBe(false);
  });

  it("D is not strong", () => {
    expect(isStrong({ key: "hook", label: "Hook", letter: "D", tip: "" })).toBe(false);
  });

  it("null is not strong", () => {
    expect(isStrong({ key: "hook", label: "Hook", letter: null, tip: "" })).toBe(false);
  });
});

describe("reportSummary", () => {
  it("no graded returns Not measured yet", () => {
    const grades: Grade[] = [
      { key: "hook", label: "Hook", letter: null, tip: "" },
      { key: "flow", label: "Flow", letter: null, tip: "" },
      { key: "payoff", label: "Payoff", letter: null, tip: "" },
      { key: "fit", label: "Fit", letter: null, tip: "" },
    ];
    expect(reportSummary(grades)).toBe("Not measured yet");
  });

  it("all four strong returns 4 of 4 strong", () => {
    const grades: Grade[] = [
      { key: "hook", label: "Hook", letter: "A", tip: "" },
      { key: "flow", label: "Flow", letter: "B", tip: "" },
      { key: "payoff", label: "Payoff", letter: "A", tip: "" },
      { key: "fit", label: "Fit", letter: "B", tip: "" },
    ];
    expect(reportSummary(grades)).toBe("4 of 4 strong");
  });

  it("three strong of four returns 3 of 4 strong", () => {
    const grades: Grade[] = [
      { key: "hook", label: "Hook", letter: "A", tip: "" },
      { key: "flow", label: "Flow", letter: "B", tip: "" },
      { key: "payoff", label: "Payoff", letter: "C", tip: "" },
      { key: "fit", label: "Fit", letter: "A", tip: "" },
    ];
    expect(reportSummary(grades)).toBe("3 of 4 strong");
  });

  it("one null and two strong returns 2 of 3 strong, 1 not measured yet", () => {
    const grades: Grade[] = [
      { key: "hook", label: "Hook", letter: "A", tip: "" },
      { key: "flow", label: "Flow", letter: "B", tip: "" },
      { key: "payoff", label: "Payoff", letter: null, tip: "" },
      { key: "fit", label: "Fit", letter: "C", tip: "" },
    ];
    expect(reportSummary(grades)).toBe("2 of 3 strong, 1 not measured yet");
  });
});
