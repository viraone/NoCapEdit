import type { HookMeasures } from "@/lib/coach/hookMeasures";

export type HookPhase = "checking" | "unfinished" | "final" | "none";

export function hookPhase(s: {
  status: string;
  hasVerdict: boolean;
  hasAi: boolean;
  canAsk: boolean;
}): HookPhase {
  if (s.status === "measuring" || s.status === "asking") return "checking";
  if ((s.status === "done" || s.status === "error") && s.hasVerdict) {
    if (s.canAsk && !s.hasAi) return "unfinished";
    return "final";
  }
  return "none";
}

export function pendingChecks(m: HookMeasures): string[] {
  if (m.tiktok) {
    const out: string[] = [];
    if (m.tiktokFacts?.cardTimes == null) out.push("Opening picture");
    if (m.tiktokFacts?.cutTimes == null) out.push("Picture fits the screen");
    return out;
  }
  return m.facesChecked ? [] : ["A close face"];
}

export function waitClock(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return "0:00";
  const total = Math.floor(ms / 1000);
  const min = Math.floor(total / 60);
  const sec = total % 60;
  return `${min}:${String(sec).padStart(2, "0")}`;
}

export function midSentence(name: string): string {
  if (name.startsWith("The ")) return "the " + name.slice(4);
  return name;
}

export function unfinishedSummary(passed: number, total: number, missing: number): string {
  const base = `${passed} of ${total} pass`;
  if (missing === 0) return base;
  if (missing === 1) return `${base}, but one check was not done`;
  return `${base}, but ${missing} checks were not done`;
}
