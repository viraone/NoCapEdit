import { describe, it, expect } from "vitest";
import { rickshawRequest, parseRickshaw } from "../../desktop/lib/rickshawFlyer.mjs";

describe("rickshawRequest", () => {
  it("carries the picture as a data URL", () => {
    const req = rickshawRequest("deepseek-flash", "abc123");
    const user = req.messages[1];
    const content = user.content as { type: string; image_url?: { url: string } }[];
    const imagePart = content.find((p) => p.type === "image_url");
    expect(imagePart?.image_url?.url).toBe("data:image/jpeg;base64,abc123");
  });
});

describe("parseRickshaw", () => {
  it("converts all-caps names to title case", () => {
    const content = JSON.stringify({
      comics: [{ name: "SAM RIVERS", billing: "headliner", city: "Austin" }],
      month: 5,
      day: 10,
    });
    const result = parseRickshaw(content);
    expect(result).not.toBeNull();
    expect(result!.comics[0].name).toBe("Sam Rivers");
  });

  it("drops host entries", () => {
    const content = JSON.stringify({
      comics: [
        { name: "Alice", billing: "host", city: "" },
        { name: "Bob", billing: "feature", city: "" },
      ],
    });
    const result = parseRickshaw(content);
    expect(result).not.toBeNull();
    expect(result!.comics).toHaveLength(1);
    expect(result!.comics[0].name).toBe("Bob");
  });

  it("returns null for bad JSON", () => {
    expect(parseRickshaw("not json")).toBeNull();
  });

  it("returns null date when out of range", () => {
    const content = JSON.stringify({
      comics: [{ name: "Alice", billing: "feature", city: "" }],
      month: 13,
      day: 1,
    });
    const result = parseRickshaw(content);
    expect(result).not.toBeNull();
    expect(result!.date).toBeNull();
  });
});

