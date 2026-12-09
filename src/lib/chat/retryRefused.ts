export function needsRetry(plan: { changes: unknown[]; refused: string[] }, by: string): boolean {
  if (plan.changes.length !== 0) return false;
  if (plan.refused.length === 0) return false;
  const trimmed = by.trim().toLowerCase();
  if (trimmed === "deepseek") return false;
  return true;
}

export function retryHint(refused: string[]): string {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const r of refused) {
    const t = r.trim();
    if (!seen.has(t)) {
      seen.add(t);
      unique.push(t);
    }
  }
  const suffix = " Text on the video is named T1, T2 and so on, exactly as listed in the facts: use only names that are listed there. Answer again with changes the app can make.";
  const prefix = "The app could not make your last answer's changes: ";
  const maxReasonsLen = 500 - prefix.length - suffix.length;
  let reasons = unique.join("; ");
  if (reasons.length > maxReasonsLen) {
    reasons = reasons.slice(0, maxReasonsLen);
  }
  return prefix + reasons + suffix;
}

export function retryHelped(second: { changes: unknown[] }): boolean {
  return second.changes.length > 0;
}

