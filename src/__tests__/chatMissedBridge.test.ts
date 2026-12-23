import { describe, it, expect } from "vitest";
import { askMissed } from "@/lib/chat/chatBridge";

describe("askMissed", () => {
  it("resolves to null when there is no window", async () => {
    const result = await askMissed({ message: "x", steps: ["a"] });
    expect(result).toBeNull();
  });
});
