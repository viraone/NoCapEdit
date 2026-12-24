import { describe, it, expect } from "vitest";
import { extraRequests, secondLook } from "@/lib/chat/secondLook";

function makePlan(raw: unknown[]) {
  return {
    steps: raw.map((r) => ({ summary: (r as { type: string }).type })),
  };
}

describe("extraRequests", () => {
  it("drops piece requests", () => {
    const more = [{ type: "caption_size", piece: 1 }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("drops types already planned", () => {
    const more = [{ type: "voice_loud" }];
    const planned = [{ type: "voice_loud" }];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("keeps only first of each type", () => {
    const more = [{ type: "voice_loud" }, { type: "voice_loud" }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([{ type: "voice_loud" }]);
  });

  it("allows up to 3 add_text with different words", () => {
    const more = [
      { type: "add_text", words: "Hook", from: "0:00", to: "0:05", where: "top" },
      { type: "add_text", words: "PURRIFIEDAIR.COM", from: "0:40", to: "0:44", where: "top" },
      { type: "add_text", words: "hook ", from: "0:10", to: "0:12" },
    ];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([
      { type: "add_text", words: "Hook", from: "0:00", to: "0:05", where: "top" },
      { type: "add_text", words: "PURRIFIEDAIR.COM", from: "0:40", to: "0:44", where: "top" },
    ]);
  });

  it("drops add_text if add_title is planned", () => {
    const more = [{ type: "add_text" }];
    const planned = [{ type: "add_title" }];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("accepts add_title when not planned", () => {
    const more = [{ type: "add_title", words: "Unboxing the filter" }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([{ type: "add_title", words: "Unboxing the filter" }]);
  });

  it("drops add_title if add_text is planned", () => {
    const more = [{ type: "add_title", words: "Unboxing the filter" }];
    const planned = [{ type: "add_text" }];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("drops non-objects and non-string types", () => {
    const more = [null, 123, { type: 123 }, { type: "unknown_type" }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("accepts cut_fillers and tighten_pauses when not planned", () => {
    const more = [{ type: "cut_fillers" }, { type: "tighten_pauses" }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([
      { type: "cut_fillers" },
      { type: "tighten_pauses" },
    ]);
  });

  it("drops cut_fillers and tighten_pauses when already planned", () => {
    const more = [{ type: "cut_fillers" }, { type: "tighten_pauses" }];
    const planned = [{ type: "cut_fillers" }, { type: "tighten_pauses" }];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("drops cut_time, keep_time, trim_to_words and fit_length", () => {
    const more = [
      { type: "cut_time" },
      { type: "keep_time" },
      { type: "trim_to_words" },
      { type: "fit_length" },
    ];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("keeps frame_fit with from and to when not planned", () => {
    const more = [{ type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([
      { type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" },
    ]);
  });

  it("accepts frame_fit with mode whole and no from/to", () => {
    const more = [{ type: "frame_fit", mode: "whole" }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([{ type: "frame_fit", mode: "whole" }]);
  });

  it("drops frame_fit with mode fill and no from/to", () => {
    const more = [{ type: "frame_fit", mode: "fill" }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("drops frame_fit with mode whole when frame_fit is already planned", () => {
    const more = [{ type: "frame_fit", mode: "whole" }];
    const planned = [{ type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" }];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("drops frame_fit with same from and to as planned", () => {
    const more = [{ type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" }];
    const planned = [{ type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" }];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("keeps frame_fit with different from/to than planned", () => {
    const more = [{ type: "frame_fit", mode: "whole", from: "2:00", to: "2:30" }];
    const planned = [{ type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" }];
    expect(extraRequests(more, planned)).toEqual([
      { type: "frame_fit", mode: "whole", from: "2:00", to: "2:30" },
    ]);
  });

  it("keeps only first frame_fit with same from/to in more", () => {
    const more = [
      { type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" },
      { type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" },
    ];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([
      { type: "frame_fit", mode: "whole", from: "1:16", to: "1:41" },
    ]);
  });

  it("accepts finish_sentence when not planned", () => {
    const more = [{ type: "finish_sentence", at: "0:57" }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([
      { type: "finish_sentence", at: "0:57" },
    ]);
  });

  it("drops finish_sentence with same at as planned", () => {
    const more = [{ type: "finish_sentence", at: "0:57" }];
    const planned = [{ type: "finish_sentence", at: "0:57" }];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("keeps finish_sentence with different at than planned", () => {
    const more = [{ type: "finish_sentence", at: "start" }];
    const planned = [{ type: "finish_sentence", at: "0:57" }];
    expect(extraRequests(more, planned)).toEqual([
      { type: "finish_sentence", at: "start" },
    ]);
  });

  it("drops finish_sentence without at", () => {
    const more = [{ type: "finish_sentence" }];
    const planned: unknown[] = [];
    expect(extraRequests(more, planned)).toEqual([]);
  });
});

describe("secondLook", () => {
  it("returns null if ask throws", async () => {
    const ask = async () => {
      throw new Error("fail");
    };
    const res = await secondLook({
      reply: "",
      turns: [],
      planned: [],
      steps: [],
      ask,
      plan: makePlan,
    });
    expect(res).toBeNull();
  });

  it("returns null if plan loses a step", async () => {
    const ask = async () => ({ reply: "```changes\n[{\"type\":\"voice_loud\"}]\n```" });
    const plan = () => {
      // Simulate a plan that drops the original step
      return { steps: [] };
    };
    const res = await secondLook({
      reply: "",
      turns: [],
      planned: [{ type: "caption_size" }],
      steps: [{ summary: "caption_size" }],
      ask,
      plan,
    });
    expect(res).toBeNull();
  });

  it("happy path returns added summaries", async () => {
    const ask = async () => ({ reply: "text\n```changes\n[{\"type\":\"voice_loud\"}]\n```" });
    const res = await secondLook({
      reply: "",
      turns: [],
      planned: [{ type: "caption_size" }],
      steps: [{ summary: "caption_size" }],
      ask,
      plan: makePlan,
    });
    expect(res).not.toBeNull();
    expect(res?.added).toEqual(["voice_loud"]);
    expect(res?.raw).toEqual([{ type: "caption_size" }, { type: "voice_loud" }]);
  });

  it("adds no framing when the whole video is already framed", () => {
    const planned = [{ type: "frame_fit", mode: "whole" }];
    expect(extraRequests([{ type: "frame_fit", mode: "whole", from: "0:00", to: "0:05" }, { type: "frame_fit", mode: "whole" }], planned)).toEqual([]);
  });
});

