import { describe, expect, it } from "vitest";
import { boldParts } from "@/lib/chat/boldParts";

describe("boldParts", () => {
  it("splits bold parts", () => {
    expect(boldParts("that line is **not** a valid opening.")).toEqual([
      { text: "that line is ", style: "plain" },
      { text: "not", style: "bold" },
      { text: " a valid opening.", style: "plain" },
    ]);
  });

  it("splits bold parts at start", () => {
    expect(boldParts("**It has no hook.** The report says so.")).toEqual([
      { text: "It has no hook.", style: "bold" },
      { text: " The report says so.", style: "plain" },
    ]);
  });

  it("splits em parts", () => {
    expect(boldParts("must *name the product and say it works*.")).toEqual([
      { text: "must ", style: "plain" },
      { text: "name the product and say it works", style: "em" },
      { text: ".", style: "plain" },
    ]);
  });

  it("splits multiple bold parts with newlines", () => {
    expect(boldParts("- **Opening:** her own line\n- **Ending:** her verdict")).toEqual([
      { text: "- ", style: "plain" },
      { text: "Opening:", style: "bold" },
      { text: " her own line\n- ", style: "plain" },
      { text: "Ending:", style: "bold" },
      { text: " her verdict", style: "plain" },
    ]);
  });

  it("returns plain part for no stars", () => {
    expect(boldParts("no stars here")).toEqual([
      { text: "no stars here", style: "plain" },
    ]);
  });

  it("does not match bold across line breaks", () => {
    expect(boldParts("**open\nclose**")).toEqual([
      { text: "**open\nclose**", style: "plain" },
    ]);
  });

  it("returns empty array for empty string", () => {
    expect(boldParts("")).toEqual([]);
  });

  it("keeps unpaired stars with spaces as plain", () => {
    expect(boldParts("2 * 3 * 4")).toEqual([
      { text: "2 * 3 * 4", style: "plain" },
    ]);
  });

  it("keeps unpaired double stars as plain", () => {
    expect(boldParts("a ** b")).toEqual([
      { text: "a ** b", style: "plain" },
    ]);
  });

  it("keeps bullet points as plain", () => {
    expect(boldParts("* item one")).toEqual([
      { text: "* item one", style: "plain" },
    ]);
  });

  it("joins to input with stars removed (example 1)", () => {
    const input = "that line is **not** a valid opening.";
    const parts = boldParts(input);
    expect(parts.map((p) => p.text).join("")).toBe("that line is not a valid opening.");
  });

  it("joins to input with stars removed (example 3)", () => {
    const input = "must *name the product and say it works*.";
    const parts = boldParts(input);
    expect(parts.map((p) => p.text).join("")).toBe("must name the product and say it works.");
  });

  it("joins to input with stars removed (example 4)", () => {
    const input = "- **Opening:** her own line\n- **Ending:** her verdict";
    const parts = boldParts(input);
    expect(parts.map((p) => p.text).join("")).toBe("- Opening: her own line\n- Ending: her verdict");
  });
});
