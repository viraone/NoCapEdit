import { describe, expect, it } from "vitest";
import { cleanMentions, findMentionRow, MAX_MENTIONS } from "../../desktop/lib/mentions.mjs";

describe("cleanMentions", () => {
  it("parses a string of mentions", () => {
    const result = cleanMentions("@DinoDadComedy @rickshawseattle, @seattlegrungecomedy @dinodadcomedy");
    expect(result.handles).toEqual(["dinodadcomedy", "rickshawseattle", "seattlegrungecomedy"]);
    expect(result.bad).toEqual([]);
  });

  it("handles invalid names and trailing dots", () => {
    const result = cleanMentions("@bad-name ok.");
    expect(result.handles).toEqual(["ok"]);
    expect(result.bad).toEqual(["@bad-name"]);
  });

  it("handles arrays and undefined", () => {
    expect(cleanMentions(["@a", "b c"]).handles).toEqual(["a", "b", "c"]);
    expect(cleanMentions(undefined)).toEqual({ handles: [], bad: [] });
  });

  it("enforces MAX_MENTIONS", () => {
    const names = Array.from({ length: 25 }, (_, i) => `@name${i}`);
    const result = cleanMentions(names);
    expect(result.handles).toHaveLength(MAX_MENTIONS);
    expect(result.bad).toHaveLength(5);
  });
});

describe("findMentionRow", () => {
  it("returns the exact row", () => {
    const nodes = [
      { id: "row_user_username", text: "rickshawseattle" },
      { id: "other", text: "rickshaw" },
    ];
    expect(findMentionRow(nodes, "rickshawseattle")).toBe(nodes[0]);
  });

  it("returns null for partial match", () => {
    const nodes = [{ id: "row_user_username", text: "rickshawseattle" }];
    expect(findMentionRow(nodes, "rickshaw")).toBeNull();
  });

  it("returns null for duplicates", () => {
    const nodes = [
      { id: "row_user_username", text: "rickshawseattle" },
      { id: "row_user_username", text: "rickshawseattle" },
    ];
    expect(findMentionRow(nodes, "rickshawseattle")).toBeNull();
  });
});
