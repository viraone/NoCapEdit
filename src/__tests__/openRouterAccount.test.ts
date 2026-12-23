import { describe, it, expect } from "vitest";
import { creditFrom, creditLabel, outOfCredit } from "@/lib/ai/openRouterAccount";

describe("creditFrom", () => {
  it("null and null gives null", () => {
    expect(creditFrom(null, null)).toBeNull();
  });

  it("junk gives null", () => {
    expect(creditFrom("x", 5)).toBeNull();
  });

  it("credits with no keyInfo gives balance", () => {
    const credits = { data: { total_credits: 10, total_usage: 5.875 } };
    const c = creditFrom(credits, null);
    expect(c).toEqual({ kind: "balance", left: 4.13 });
    expect(creditLabel(c!)).toBe("Credit left: $4.13");
  });

  it("cap 2 with balance 4.125 gives keyLimit 2", () => {
    const credits = { data: { total_credits: 10, total_usage: 5.875 } };
    const keyInfo = { data: { limit_remaining: 2 } };
    const c = creditFrom(credits, keyInfo);
    expect(c).toEqual({ kind: "keyLimit", left: 2 });
  });

  it("cap 9 with balance 4.125 gives balance 4.13", () => {
    const credits = { data: { total_credits: 10, total_usage: 5.875 } };
    const keyInfo = { data: { limit_remaining: 9 } };
    const c = creditFrom(credits, keyInfo);
    expect(c).toEqual({ kind: "balance", left: 4.13 });
  });

  it("cap 2 and no credits gives keyLimit 2", () => {
    const keyInfo = { data: { limit_remaining: 2 } };
    const c = creditFrom(null, keyInfo);
    expect(c).toEqual({ kind: "keyLimit", left: 2 });
  });

  it("balance 0 with free tier and remaining 37 gives free 37", () => {
    const credits = { data: { total_credits: 10, total_usage: 10 } };
    const keyInfo = {
      data: {
        is_free_tier: true,
        free_model_daily_requests: { remaining: 37 },
      },
    };
    const c = creditFrom(credits, keyInfo);
    expect(c).toEqual({ kind: "free", requestsLeft: 37 });
    expect(creditLabel(c!)).toBe("Free plan: 37 free requests left today");
  });

  it("balance 0 without free tier gives balance 0", () => {
    const credits = { data: { total_credits: 10, total_usage: 10 } };
    const keyInfo = { data: { is_free_tier: false } };
    const c = creditFrom(credits, keyInfo);
    expect(c).toEqual({ kind: "balance", left: 0 });
    expect(creditLabel(c!)).toBe("No credit left");
    expect(outOfCredit(c)).toBe(true);
  });

  it("negative balance clamps to 0", () => {
    const credits = { data: { total_credits: 1, total_usage: 3 } };
    const c = creditFrom(credits, null);
    expect(c).toEqual({ kind: "balance", left: 0 });
  });

  it("only keyInfo with usage gives used", () => {
    const keyInfo = { data: { usage: 1.2345, is_free_tier: false } };
    const c = creditFrom(null, keyInfo);
    expect(c).toEqual({ kind: "used", used: 1.23 });
    expect(creditLabel(c!)).toBe("Used so far: $1.23");
  });
});

describe("outOfCredit", () => {
  it("null is false", () => {
    expect(outOfCredit(null)).toBe(false);
  });

  it("free with requestsLeft 0 is true", () => {
    expect(outOfCredit({ kind: "free", requestsLeft: 0 })).toBe(true);
  });

  it("free with requestsLeft 1 label", () => {
    expect(creditLabel({ kind: "free", requestsLeft: 1 })).toBe(
      "Free plan: 1 free request left today"
    );
  });
});
