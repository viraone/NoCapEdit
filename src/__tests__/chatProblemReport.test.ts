import { describe, expect, it } from "vitest";
import { dropUnaskedCuts } from "@/lib/chat/problemReport";
import { chatMessages } from "../../desktop/lib/reelChat.mjs";

const cut = { type: "cut_time", from: "0:10.52", to: "0:11.45" };
const cap = { type: "make_captions" };

type RawItem = { type: string; from?: string; to?: string };

describe("dropUnaskedCuts", () => {
  describe("hearing problem without cut request drops cut steps", () => {
    const hearingMessages = [
      "from 0:10.52 to 0:11.45\nthe subtitle is: 'for three cats'\nbut i am not hearing the entire audio of this. please investigate",
      "at 0:11 the word cats is missing, can you check?",
      "the audio cuts off from 0:10 to 0:12, why?",
      "something is wrong with the sound around 11 seconds",
      "the voice is cut off",
    ];

    for (const message of hearingMessages) {
      it(`drops cut step for: ${message.slice(0, 40)}`, () => {
        const raw: RawItem[] = [cut, cap];
        const result = dropUnaskedCuts(message, "I can't hear it.", raw);
        expect(result.raw).toEqual([cap]);
        expect(result.text).toBe("I can't hear it.");
      });
    }
  });

  describe("cut request or non-hearing keeps raw unchanged", () => {
    const keepMessages = [
      "cut from 0:10.52 to 0:11.45",
      "i can't hear anything from 0:10.52 to 0:11.45, cut it out",
      "the sound is bad from 0:10 to 0:12, please cut that part",
      "cut off the first 3 seconds, the audio is missing there",
      "cut out the part where I cannot be heard",
      "audio is missing there so take that bit out",
      "cut out the ums",
      "make the captions bigger",
      "i can't hear it " + "x".repeat(320),
    ];

    for (const message of keepMessages) {
      it(`keeps raw for: ${message.slice(0, 40)}`, () => {
        const raw: RawItem[] = [cut, cap];
        const result = dropUnaskedCuts(message, "I can't hear it.", raw);
        expect(result.raw).toBe(raw);
      });
    }
  });

  describe("text tidying", () => {
    it("removes trailing colon sentence", () => {
      const raw: RawItem[] = [cut];
      const result = dropUnaskedCuts(
        "the voice is cut off",
        "I can't hear the video. If you want that stretch cut, I can do it:",
        raw
      );
      expect(result.text).toBe("I can't hear the video.");
      expect(result.raw).toEqual([]);
    });

    it("uses fallback when only colon sentence remains", () => {
      const raw: RawItem[] = [cut];
      const result = dropUnaskedCuts(
        "the voice is cut off",
        "If you want it cut, I can do it:",
        raw
      );
      expect(result.text).toBe(
        "I can't hear the video, so I can't check that sound. Nothing was changed."
      );
    });
  });

  describe("no cut step is untouched", () => {
    it("returns same text and same array when no cut in raw", () => {
      const raw: RawItem[] = [cap];
      const result = dropUnaskedCuts("the voice is cut off", "Here:", raw);
      expect(result.text).toBe("Here:");
      expect(result.raw).toBe(raw);
    });
  });
});

describe("chat prompts carry problem report rule", () => {
  it("includes PROBLEM REPORTS ARE NOT EDIT REQUESTS for length facts", () => {
    const messages = chatMessages({
      facts: "Length: 20 seconds\n",
      turns: [{ role: "you", text: "hi" }],
    });
    expect(messages[0].content).toContain(
      "PROBLEM REPORTS ARE NOT EDIT REQUESTS"
    );
  });

  it("includes PROBLEM REPORTS ARE NOT EDIT REQUESTS for audience facts", () => {
    const messages = chatMessages({
      facts: "AUDIENCE: TikTok\n",
      turns: [{ role: "you", text: "hi" }],
    });
    expect(messages[0].content).toContain(
      "PROBLEM REPORTS ARE NOT EDIT REQUESTS"
    );
  });
});
