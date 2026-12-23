export const ADD_CREDIT_URL = "https://openrouter.ai/settings/credits";

export type OrCredit =
  | { kind: "balance"; left: number }
  | { kind: "keyLimit"; left: number }
  | { kind: "free"; requestsLeft: number | null }
  | { kind: "used"; used: number };

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function money(x: number): number {
  return Math.max(0, Math.round(x * 100) / 100);
}

function isNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

export function creditFrom(credits: unknown, keyInfo: unknown): OrCredit | null {
  let balance: number | null = null;
  if (isRecord(credits) && isRecord(credits.data)) {
    const totalCredits = credits.data.total_credits;
    const totalUsage = credits.data.total_usage;
    if (isNumber(totalCredits) && isNumber(totalUsage)) {
      balance = totalCredits - totalUsage;
    }
  }

  let cap: number | null = null;
  let freeTier = false;
  let requestsLeft: number | null = null;
  let usage: number | null = null;

  if (isRecord(keyInfo) && isRecord(keyInfo.data)) {
    const data = keyInfo.data;
    if (isNumber(data.limit_remaining)) {
      cap = data.limit_remaining;
    }
    freeTier = data.is_free_tier === true;
    if (isRecord(data.free_model_daily_requests)) {
      const remaining = data.free_model_daily_requests.remaining;
      if (isNumber(remaining)) {
        requestsLeft = remaining;
      }
    }
    if (isNumber(data.usage)) {
      usage = data.usage;
    }
  }

  if (cap !== null && (balance === null || cap <= balance)) {
    return { kind: "keyLimit", left: money(cap) };
  }

  if (balance !== null) {
    if (balance <= 0 && freeTier) {
      return { kind: "free", requestsLeft };
    }
    return { kind: "balance", left: money(balance) };
  }

  if (freeTier) {
    return { kind: "free", requestsLeft };
  }

  if (usage !== null) {
    return { kind: "used", used: money(usage) };
  }

  return null;
}

export function creditLabel(c: OrCredit): string {
  if (c.kind === "balance" || c.kind === "keyLimit") {
    if (c.left <= 0) {
      return "No credit left";
    }
    if (c.kind === "balance") {
      return `Credit left: $${c.left.toFixed(2)}`;
    }
    return `Left on this key: $${c.left.toFixed(2)}`;
  }

  if (c.kind === "free") {
    if (c.requestsLeft === null) {
      return "Free plan: free models only";
    }
    if (c.requestsLeft === 1) {
      return "Free plan: 1 free request left today";
    }
    return `Free plan: ${c.requestsLeft} free requests left today`;
  }

  return `Used so far: $${c.used.toFixed(2)}`;
}

export function outOfCredit(c: OrCredit | null): boolean {
  if (c === null) {
    return false;
  }
  if (c.kind === "balance" || c.kind === "keyLimit") {
    return c.left <= 0;
  }
  if (c.kind === "free") {
    return c.requestsLeft === 0;
  }
  return false;
}
