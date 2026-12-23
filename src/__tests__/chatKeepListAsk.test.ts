import { describe, expect, it } from "vitest";
import { keepListFromAsk } from "@/lib/chat/keepListAsk";

describe("keepListFromAsk", () => {
  it("parses the example message correctly", () => {
    const message = [
      "Export a 40–45 second 9:16 vertical TikTok video.",
      "2. FIX THE CUTS:",
      "- Cut the opening logo (00:00–00:04), but start cleanly at the very beginning of the sentence.",
      "- Remove the GasBadge Pro / TVOC meter explanation completely—make sure NO flash remains.",
      '- Keep: Hook/setup -> "We will now introduce ammonia to the chamber and start the filter" -> 35 PPM spike & 8–10 PPM / 2–3 PPM comparison -> the full 10-minute time-lapse (1:47 to 1:57 dropping to 0.00 PPM) -> 2-second Purrified Air end logo.',
    ].join("\n");

    const result = keepListFromAsk(message);
    expect(result).not.toBeNull();
    expect(result!.type).toBe("keep_parts");
    expect(result!.parts).toEqual([
      "Hook/setup",
      '"We will now introduce ammonia to the chamber and start the filter"',
      "35 PPM spike & 8–10 PPM / 2–3 PPM comparison",
      "the full 10-minute time-lapse (1:47 to 1:57 dropping to 0.00 PPM)",
      "2-second Purrified Air end logo",
    ]);
    expect(result!.leave_out).toEqual([
      "the opening logo",
      "the GasBadge Pro / TVOC meter explanation",
    ]);
    expect(result!.asked_length).toBe(45);
  });

  it("parses simple keep list with arrow", () => {
    const message = "Keep: the intro → the result";
    const result = keepListFromAsk(message);
    expect(result).not.toBeNull();
    expect(result!.parts).toEqual(["the intro", "the result"]);
    expect(result!.leave_out).toEqual([]);
    expect(result!.asked_length).toBeUndefined();
  });

  it("returns null when every item has a time range", () => {
    const message =
      "Keep: Hook (0:04–0:12) -> The test (0:50–1:15) -> Outro (1:42–1:57)";
    const result = keepListFromAsk(message);
    expect(result).toBeNull();
  });

  it("returns null when no colon list", () => {
    const message = "Keep the intro and the result.";
    const result = keepListFromAsk(message);
    expect(result).toBeNull();
  });

  it("returns null when only one item", () => {
    const message = "Keep: only the intro";
    const result = keepListFromAsk(message);
    expect(result).toBeNull();
  });

  it("skips leave_out items starting with a digit", () => {
    const message = ["- Cut 00:13–00:49 completely", "Keep: a -> b"].join("\n");
    const result = keepListFromAsk(message);
    expect(result).not.toBeNull();
    expect(result!.leave_out).toEqual([]);
  });

  it("returns null when Keep is not at start of stripped line", () => {
    const message = 'Intro (00:00–00:12): Keep "Today we are unboxing"';
    const result = keepListFromAsk(message);
    expect(result).toBeNull();
  });
});
