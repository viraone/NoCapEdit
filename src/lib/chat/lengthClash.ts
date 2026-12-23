import type { PlanStep } from "@/lib/chat/wholeEdit";

export interface LengthClash {
  asked: number;
  kept: number;
  choice?: "keep" | "trim";
}

export function askedLengthOf(entry: unknown): number | null {
  if (typeof entry !== "object" || entry === null) {
    return null;
  }
  const raw = (entry as Record<string, unknown>).asked_length;
  let value: number | null = null;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    value = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isFinite(parsed)) {
        value = parsed;
      }
    }
  }
  if (value === null) {
    return null;
  }
  if (value < 5 || value > 600) {
    return null;
  }
  return Math.round(value);
}

export function keptAfter(total: number, ranges: { from: number; to: number }[]): number {
  let cut = 0;
  for (const r of ranges) {
    cut += r.to - r.from;
  }
  const result = total - cut;
  if (result < 0) {
    return 0;
  }
  return result;
}

export function lengthClash(asked: number | null, kept: number): LengthClash | null {
  if (asked === null) {
    return null;
  }
  if (kept <= asked * 1.1 + 1) {
    return null;
  }
  return { asked, kept: Math.round(kept) };
}

export function clashLine(c: LengthClash): string {
  if (c.choice === "keep") {
    return `You asked for about ${c.asked} seconds. Keeping the parts you listed: about ${c.kept} seconds.`;
  }
  if (c.choice === "trim") {
    return `The parts you listed add up to about ${c.kept} seconds, so a step was added that cuts them down to the best ${c.asked} seconds.`;
  }
  return `You asked for about ${c.asked} seconds, but the parts you listed add up to about ${c.kept} seconds. As it stands the video will be about ${c.kept} seconds, a little less once pauses are cut.`;
}

export function withTrimStep(steps: PlanStep[], seconds: number): PlanStep[] {
  for (const step of steps) {
    if (step.raw.type === "fit_length") {
      return steps;
    }
  }
  let keepIndex = -1;
  for (let i = 0; i < steps.length; i++) {
    if (steps[i].raw.type === "keep_time") {
      keepIndex = i;
      break;
    }
  }
  if (keepIndex === -1) {
    return steps;
  }
  let insertIndex = keepIndex + 1;
  while (insertIndex < steps.length) {
    const t = steps[insertIndex].raw.type;
    if (t === "cut_fillers" || t === "tighten_pauses") {
      insertIndex++;
    } else {
      break;
    }
  }
  const newStep: PlanStep = {
    kind: "deferred",
    type: "fit_length",
    summary: `Cut what is left down to the best ${seconds} seconds`,
    raw: { type: "fit_length", seconds },
  };
  const result = [...steps];
  result.splice(insertIndex, 0, newStep);
  return result;
}
