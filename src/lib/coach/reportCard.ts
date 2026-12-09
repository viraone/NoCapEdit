export type Letter = "A" | "B" | "C" | "D";
export type GradeKey = "hook" | "flow" | "payoff" | "fit";

export interface Grade {
  key: GradeKey;
  label: string;
  letter: Letter | null;
  tip: string;
}

export interface ReportInput {
  hook: { level: "weak" | "okay" | "strong"; good: string[]; bad: string[] } | null;
  flow: { riskSeconds: number; duration: number; firstWhy: string | null } | null;
  payoff: { promise: string | null; found: boolean };
  fit: { level: "ok" | "look" | "warn"; text: string }[] | null;
}

export function reportCard(input: ReportInput): Grade[] {
  const grades: Grade[] = [];

  // hook
  if (input.hook === null) {
    grades.push({ key: "hook", label: "Hook", letter: null, tip: "Measuring your opening…" });
  } else if (input.hook.level === "strong") {
    grades.push({
      key: "hook",
      label: "Hook",
      letter: "A",
      tip: input.hook.good[0] || "Your opening grabs attention.",
    });
  } else if (input.hook.level === "okay") {
    grades.push({
      key: "hook",
      label: "Hook",
      letter: "B",
      tip: input.hook.bad[0] || "Your opening is decent; sharpen it.",
    });
  } else {
    grades.push({
      key: "hook",
      label: "Hook",
      letter: "D",
      tip: input.hook.bad[0] || "Your opening needs work.",
    });
  }

  // flow
  if (input.flow === null) {
    grades.push({ key: "flow", label: "Flow", letter: null, tip: "Measuring your sound…" });
  } else {
    const share = input.flow.duration > 0 ? input.flow.riskSeconds / input.flow.duration : 0;
    if (share <= 0) {
      grades.push({ key: "flow", label: "Flow", letter: "A", tip: "No dead air or still spots found." });
    } else if (share < 0.1) {
      grades.push({
        key: "flow",
        label: "Flow",
        letter: "B",
        tip: input.flow.firstWhy || "Some stretches may lose viewers.",
      });
    } else if (share < 0.25) {
      grades.push({
        key: "flow",
        label: "Flow",
        letter: "C",
        tip: input.flow.firstWhy || "Some stretches may lose viewers.",
      });
    } else {
      grades.push({
        key: "flow",
        label: "Flow",
        letter: "D",
        tip: input.flow.firstWhy || "Some stretches may lose viewers.",
      });
    }
  }

  // payoff
  if (input.payoff.promise === null || input.payoff.promise.trim() === "") {
    grades.push({ key: "payoff", label: "Payoff", letter: null, tip: "Write your promise to grade the ending." });
  } else if (input.payoff.found) {
    grades.push({ key: "payoff", label: "Payoff", letter: "A", tip: "The ending delivers on your promise." });
  } else {
    grades.push({ key: "payoff", label: "Payoff", letter: "C", tip: "Your promise does not show up in the captions." });
  }

  // fit
  if (input.fit === null) {
    grades.push({ key: "fit", label: "Fit", letter: null, tip: "Checking your video…" });
  } else {
    const warns = input.fit.filter((i) => i.level === "warn");
    const looks = input.fit.filter((i) => i.level === "look");
    if (warns.length === 0 && looks.length === 0) {
      grades.push({ key: "fit", label: "Fit", letter: "A", tip: "Ready for posting." });
    } else if (warns.length === 0) {
      grades.push({ key: "fit", label: "Fit", letter: "B", tip: looks[0].text });
    } else if (warns.length === 1) {
      grades.push({ key: "fit", label: "Fit", letter: "C", tip: warns[0].text });
    } else {
      grades.push({ key: "fit", label: "Fit", letter: "D", tip: warns[0].text });
    }
  }

  return grades;
}

export function isStrong(g: Grade): boolean {
  return g.letter === "A" || g.letter === "B";
}

export function reportSummary(grades: Grade[]): string {
  const graded = grades.filter((g) => g.letter !== null);
  if (graded.length === 0) {
    return "Not measured yet";
  }
  const strong = graded.filter(isStrong).length;
  const nullCount = grades.filter((g) => g.letter === null).length;
  let summary = `${strong} of ${graded.length} strong`;
  if (nullCount > 0) {
    summary += `, ${nullCount} not measured yet`;
  }
  return summary;
}
