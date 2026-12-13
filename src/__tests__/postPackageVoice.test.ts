import { describe, it, expect } from "vitest";
import { validPackageAsk, packageMessages } from "../../desktop/lib/postPackage.mjs";

describe("postPackage voice and seen", () => {
  it("validPackageAsk accepts ask without voice and seen", () => {
    expect(validPackageAsk({ facts: "test facts" })).toBe(true);
  });

  it("validPackageAsk rejects invalid speaker", () => {
    expect(validPackageAsk({ facts: "test facts", voice: { speaker: "them" } })).toBe(false);
  });

  it("validPackageAsk rejects brand longer than 60 chars", () => {
    const longBrand = "a".repeat(61);
    expect(validPackageAsk({ facts: "test facts", voice: { speaker: "me", brand: longBrand } })).toBe(false);
  });

  it("packageMessages is unchanged without voice and seen", () => {
    const ask = { facts: "test facts" };
    const messages = packageMessages(ask);
    expect(messages[0].content).not.toContain("VOICE:");
    expect(messages[1].content).toBe("Facts about the video:\ntest facts");
  });

  it("packageMessages adds review voice text to system message", () => {
    const ask = { facts: "test facts", voice: { speaker: "review" as const } };
    const messages = packageMessages(ask);
    expect(messages[0].content).toContain("VOICE: The video is another person's review");
    expect(messages[0].content).toContain("Never write I, me, my, we or our");
  });

  it("packageMessages adds me voice text to system message", () => {
    const ask = { facts: "test facts", voice: { speaker: "me" as const } };
    const messages = packageMessages(ask);
    expect(messages[0].content).toContain("VOICE: The person talking is the one posting, so first person is fine.");
  });

  it("packageMessages adds brand to system message", () => {
    const ask = { facts: "test facts", voice: { speaker: "me" as const, brand: "  My Brand  " } };
    const messages = packageMessages(ask);
    expect(messages[0].content).toContain('The product is spelled exactly "My Brand".');
  });

  it("packageMessages adds seen to user message", () => {
    const ask = { facts: "test facts", seen: "A cat\nsitting" };
    const messages = packageMessages(ask);
    expect(messages[1].content).toContain("What the pictures show: A cat sitting");
  });
});
