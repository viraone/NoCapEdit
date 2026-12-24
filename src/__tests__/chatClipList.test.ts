import { describe, expect, it } from "vitest";
import { clipListFromAsk, exactProducerWords } from "@/lib/chat/clipList";

describe("clipListFromAsk", () => {
  it("parses a single clip line with one range", () => {
    const message = [
      "- Clip 1 (00:06–00:11): Vacuum-forming the heated white plastic sheet.",
      "- Clip 2 (00:12–00:20): Sanding the edges.",
    ].join("\n");
    const result = clipListFromAsk(message);
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      n: 1,
      ranges: [{ from: 6, to: 11 }],
      label: null,
    });
    expect(result[1]).toEqual({
      n: 2,
      ranges: [{ from: 12, to: 20 }],
      label: null,
    });
  });

  it("parses a clip line with multiple ranges and jump text", () => {
    const message = [
      "- Clip 1 (00:06–00:11): First.",
      "- Clip 4 (01:33–01:37, jump to 01:42–01:46): Routing the bottom intake frame",
    ].join("\n");
    const result = clipListFromAsk(message);
    expect(result).toHaveLength(2);
    const clip4 = result.find((c) => c.n === 4);
    expect(clip4).toBeDefined();
    expect(clip4!.ranges).toEqual([
      { from: 93, to: 97 },
      { from: 102, to: 106 },
    ]);
  });

  it("attaches labels from label lines", () => {
    const message = [
      "- Clip 1 (00:06–00:11): First.",
      "- Clip 2 (00:12–00:20): Second.",
      '  - Clip 1: "1. Vacuum-forming the shell"',
      '  - Clip 9: "9. Filter & Velcro mounts ready"',
    ].join("\n");
    const result = clipListFromAsk(message);
    const clip1 = result.find((c) => c.n === 1);
    expect(clip1!.label).toBe("1. Vacuum-forming the shell");
  });

  it("returns empty array when fewer than 2 clips have ranges", () => {
    const message = "- Clip 1 (00:06–00:11): Only one.";
    const result = clipListFromAsk(message);
    expect(result).toEqual([]);
  });

  it("returns empty array when no clip lines exist", () => {
    const message = "Just some text with no clips.";
    const result = clipListFromAsk(message);
    expect(result).toEqual([]);
  });

  it("parses times with decimals", () => {
    const message = [
      "- Clip 1 (0:05.35–0:10.50): First.",
      "- Clip 2 (0:11–0:20): Second.",
    ].join("\n");
    const result = clipListFromAsk(message);
    expect(result[0].ranges[0]).toEqual({ from: 5.35, to: 10.5 });
  });

  it("parses ranges written with ' to '", () => {
    const message = [
      "- Clip 1 (00:06 to 00:11): First.",
      "- Clip 2 (00:12 to 00:20): Second.",
    ].join("\n");
    const result = clipListFromAsk(message);
    expect(result[0].ranges[0]).toEqual({ from: 6, to: 11 });
  });

  it("drops ranges where end is not after start", () => {
    const message = [
      "- Clip 1 (00:11–00:06): Bad range.",
      "- Clip 2 (00:12–00:20): Good range.",
    ].join("\n");
    const result = clipListFromAsk(message);
    // Clip 1 has no valid ranges, so only clip 2 remains -> fewer than 2 -> []
    expect(result).toEqual([]);
  });
});

describe("exactProducerWords", () => {
  it("returns the producer's exact quoted string when it matches loosely", () => {
    const words = "How a Purrified Air filter is built by hand";
    const message = 'Title: "How a Purrified Air filter is built by hand 🛠️🐱"';
    const result = exactProducerWords(words, message);
    expect(result).toBe("How a Purrified Air filter is built by hand 🛠️🐱");
  });

  it("returns words unchanged when exact match exists", () => {
    const words = "PURRIFIEDAIR.COM";
    const message = 'Link: "PURRIFIEDAIR.COM"';
    const result = exactProducerWords(words, message);
    expect(result).toBe("PURRIFIEDAIR.COM");
  });

  it("returns words unchanged when not found", () => {
    const words = "Not in message";
    const message = 'Something else: "Completely different"';
    const result = exactProducerWords(words, message);
    expect(result).toBe("Not in message");
  });
});
