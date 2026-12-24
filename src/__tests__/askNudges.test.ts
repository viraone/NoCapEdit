import { describe, expect, it } from "vitest";
import { fixNudges, nudgesFromAsk } from "@/lib/chat/askNudges";

const pieces = [{ start: 0 }, { start: 16.2 }, { start: 35.51 }, { start: 45.96 }];
const ASK = [
  "1. FIX THE ENDING CUTOFF (01:02–01:03):",
  '- Extend the final clip by 0.5–1 second so her final word "equal." finishes cleanly.',
  '- 00:45–00:46: Shift the start of the "Overall, if you are interested..." clip back ~0.4 seconds so it plays.',
  '- 00:35–00:36: Shift the start of "The Purrified Air..." back ~0.2 seconds so "The" plays cleanly.',
  '- 00:16: Give "Instead of mounting..." ~0.15 seconds of lead-in so the first syllable is not clipped.',
  "- Add lo-fi music, fading out smoothly over the final 1 second.",
].join("\n");

describe("nudges from the producer's words", () => {
  it("reads each amount and the piece it belongs to", () => {
    expect(nudgesFromAsk(ASK, pieces)).toEqual([
      { piece: 2, start: 0.15, end: 0 },
      { piece: 3, start: 0.2, end: 0 },
      { piece: 4, start: 0.4, end: 0.75 },
    ]);
  });
  it("replaces the model's sentence mending, and leaves other asks alone", () => {
    const model = [{ type: "finish_sentence", at: "0:16" }, { type: "add_music", volume: 9 }];
    expect((fixNudges(model, ASK, pieces) as { type: string }[]).map((e) => e.type)).toEqual([
      "extend_piece", "extend_piece", "extend_piece", "add_music",
    ]);
    expect(fixNudges(model, "finish the sentence at 0:16", pieces)).toEqual(model);
  });
});
