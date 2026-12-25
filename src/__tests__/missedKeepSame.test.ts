import { describe, expect, it } from "vitest";
import { withoutKept } from "@/lib/chat/missedCheck";

const ASK = 'Keep the exact same 16:9 letterbox framing, top hook banner, PURRIFIEDAIR.COM end CTA, and caption styling/spelling, and fix these 2 issues:\n- Shift the start of the "Overall" clip back 0.4 seconds';
const left = (ask: string, ...asked: string[]) => withoutKept(asked.map((a) => ({ asked: a, why: "" })), ask).map((i) => i.asked);

describe("withoutKept", () => {
  it("drops keep-it-the-same lines and leaves real misses", () => {
    expect(left(ASK, "exact same 16:9 letterbox framing", "top hook banner", "PURRIFIEDAIR.COM end CTA", "caption styling/spelling", 'Shift the start of the "Overall" clip back ~0.4 seconds'))
      .toEqual(['Shift the start of the "Overall" clip back ~0.4 seconds']);
  });

  it("drops nothing when the message has no such opening", () => {
    expect(left("Add a top hook banner.", "top hook banner")).toEqual(["top hook banner"]);
  });

  it("drops a keep-it-the-same line whatever its capital letters", () => {
    expect(left(ASK, "TOP HOOK BANNER", "Caption Styling/Spelling", "Extend the final clip by 0.15 seconds"))
      .toEqual(["Extend the final clip by 0.15 seconds"]);
  });
});
