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

  it("drops add_text if add_title is planned", () => {
    const more = [{ type: "add_text" }];
    const planned = [{ type: "add_title" }];
    expect(extraRequests(more, planned)).toEqual([]);
  });

  it("drops non-objects and non-string types", () => {
    const more = [null, 123, { type: 123 }, { type: "unknown_type" }];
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
});
