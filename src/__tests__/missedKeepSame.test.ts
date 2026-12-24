import { describe, expect, it } from "vitest";
import { missedMessages } from "../../desktop/lib/missedAsks.mjs";

describe("the keep-it-the-same clause", () => {
  const sent = (ask: string) => JSON.stringify(missedMessages(ask, ["Shorten long pauses"], undefined));

  it("is left out of what the check is shown, and the asks stay", () => {
    const text = sent('Keep the exact same letterbox framing and caption styling, and fix these 2 issues:\n- Shift the start back 0.4 seconds');
    expect(text).not.toContain("letterbox framing");
    expect(text).toContain("fix these 2 issues");
    expect(text).toContain("Shift the start back 0.4 seconds");
  });

  it("leaves a list of parts to keep alone", () => {
    expect(sent("Keep: the hook -> the test -> the end logo")).toContain("Keep: the hook");
  });
});
