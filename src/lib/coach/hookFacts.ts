import type { HookVerdict } from "@/lib/coach/hookVerdict";
import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { hookSummary } from "@/lib/coach/hookSummary";
import { measureLines } from "@/lib/coach/hookVerdict";

export function hookFacts(report: { verdict: HookVerdict; measures: HookMeasures } | "stale" | null): string {
  if (report === null) return "";
  if (report === "stale") {
    return "\nThe Hook report is out of date because the video changed. If asked how good the hook or opening is, say to press Measure again on the Hook tab, and do not rate it yourself.";
  }

  const { verdict, measures } = report;
  const summary = hookSummary(verdict);
  const lines = measureLines(measures);

  const passing = verdict.good.length > 0 ? verdict.good.join("; ") : "none";
  const failing = verdict.bad.length > 0 ? verdict.bad.join("; ") : "none";
  const measured = lines.map((l) => `${l.label}: ${l.value}`).join("; ");

  return `\nThe app's Hook report for this video as it is now: ${summary.title}, ${summary.passed} of ${summary.total} checks pass. Passing: ${passing}. Failing: ${failing}.\nMeasured: ${measured}.\nWhen asked about the hook or the opening, agree with this report. Never call it stronger or weaker than it says.`;
}
