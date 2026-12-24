import { describe, it, expect } from "vitest";
import { fillFromClipList } from "@/lib/chat/clipFill";

describe("fillFromClipList", () => {
  it("adds missing label and CTA", () => {
    const askText = [
      "- Clip 1 (00:06–00:11): a.",
      "- Clip 9 (03:23–03:28): b.",
      "Step labels:",
      "  - Clip 1: \"1. Shell\"",
      "- CTA (during Clip 9): Bold white text \"SITE.COM\" in the top bar.",
    ].join("\n");

    const entries: unknown[] = [
      { type: "fit_length", seconds: 10 },
    ];
    const result = fillFromClipList(entries, askText);

    expect(result).toHaveLength(4);
    expect(result[0]).toEqual({
      type: "keep_time",
      keep: [
        { from: "0:06", to: "0:11" },
        { from: "3:23", to: "3:28" },
      ],
    });
    expect(result[1]).toEqual({ type: "fit_length", seconds: 10 });
    expect(result[2]).toEqual({ type: "add_text", words: "1. Shell", where: "bottom" });
    expect(result[3]).toEqual({ type: "add_text", words: "SITE.COM", where: "top" });
  });

  it("does not add words already carried", () => {
    const askText = [
      "- Clip 1 (00:06–00:11): a.",
      "Step labels:",
      "  - Clip 1: \"1. Shell\"",
    ].join("\n");

    const entries: unknown[] = [
      { type: "add_text", words: "1. Shell", where: "bottom" },
    ];
    const result = fillFromClipList(entries, askText);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ type: "add_text", words: "1. Shell", where: "bottom" });
  });

  it("adds keep_time first when no keep entries exist", () => {
    const askText = [
      "- Clip 1 (00:06–00:11): a.",
      "- Clip 9 (03:23–03:28): b.",
    ].join("\n");

    const entries: unknown[] = [
      { type: "cut_time", from: "0:00", to: "0:06" },
      { type: "speed", speed: 1.25 },
    ];
    const result = fillFromClipList(entries, askText);

    expect(result).toHaveLength(3);
    expect(result[0]).toEqual({
      type: "keep_time",
      keep: [
        { from: "0:06", to: "0:11" },
        { from: "3:23", to: "3:28" },
      ],
    });
    expect(result[1]).toEqual({ type: "cut_time", from: "0:00", to: "0:06" });
    expect(result[2]).toEqual({ type: "speed", speed: 1.25 });
  });

  it("does not add keep_time when one is present", () => {
    const askText = [
      "- Clip 1 (00:06–00:11): a.",
    ].join("\n");

    const entries: unknown[] = [
      { type: "keep_time", keep: [] },
      { type: "cut_time", from: "0:00", to: "0:06" },
    ];
    const result = fillFromClipList(entries, askText);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({ type: "keep_time", keep: [] });
    expect(result[1]).toEqual({ type: "cut_time", from: "0:00", to: "0:06" });
  });

  it("skips rule when remove clips text is present", () => {
    const askText = [
      "Remove these clips:",
      "- Clip 1 (00:06–00:11): a.",
    ].join("\n");

    const entries: unknown[] = [
      { type: "cut_time", from: "0:00", to: "0:06" },
    ];
    const result = fillFromClipList(entries, askText);

    expect(result).toEqual(entries);
  });

  it("skips rule when videoLength is smaller than max to", () => {
    const askText = [
      "- Clip 1 (00:06–00:11): a.",
    ].join("\n");

    const entries: unknown[] = [
      { type: "cut_time", from: "0:00", to: "0:06" },
    ];
    const result = fillFromClipList(entries, askText, 36);

    expect(result).toEqual(entries);
  });

  it("adds rule when videoLength is larger than max to", () => {
    const askText = [
      "- Clip 1 (00:06–00:11): a.",
      "- Clip 9 (03:23–03:28): b.",
    ].join("\n");

    const entries: unknown[] = [
      { type: "cut_time", from: "0:00", to: "0:06" },
    ];
    const result = fillFromClipList(entries, askText, 209);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      type: "keep_time",
      keep: [
        { from: "0:06", to: "0:11" },
        { from: "3:23", to: "3:28" },
      ],
    });
    expect(result[1]).toEqual({ type: "cut_time", from: "0:00", to: "0:06" });
  });

  it("returns entries unchanged when no clip list", () => {
    const askText = "Just some text without clips";
    const entries: unknown[] = [
      { type: "fit_length", seconds: 10 },
    ];
    const result = fillFromClipList(entries, askText);

    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({ type: "fit_length", seconds: 10 });
  });

  it("returns empty entries unchanged", () => {
    const askText = [
      "- Clip 1 (00:06–00:11): a.",
    ].join("\n");

    const entries: unknown[] = [];
    const result = fillFromClipList(entries, askText);

    expect(result).toHaveLength(0);
  });
});
