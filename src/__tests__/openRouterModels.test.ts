import { describe, it, expect } from "vitest";
import {
  parseOrModels,
  idsFrom,
  priceLabel,
  searchModels,
  groupModels,
} from "@/lib/ai/openRouterModels";
import type { OrModel } from "@/lib/ai/openRouterModels";

function item(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "openai/gpt-6-luna",
    name: "OpenAI: GPT-6 Luna",
    context_length: 1048576,
    architecture: {
      input_modalities: ["text", "image"],
      output_modalities: ["text"],
    },
    pricing: { prompt: "0.00000015", completion: "0.0000006" },
    ...over,
  };
}

function model(over: Partial<OrModel> = {}): OrModel {
  return {
    id: "openai/gpt-6-luna",
    name: "GPT-6 Luna",
    maker: "OpenAI",
    pictures: true,
    free: false,
    priceIn: 0.15,
    priceOut: 0.6,
    context: 1048576,
    ...over,
  };
}

describe("parseOrModels", () => {
  it("not an object gives []", () => {
    expect(parseOrModels(null)).toEqual([]);
    expect(parseOrModels("x")).toEqual([]);
    expect(parseOrModels(5)).toEqual([]);
    expect(parseOrModels([1, 2])).toEqual([]);
  });

  it("missing or non-array data gives []", () => {
    expect(parseOrModels({})).toEqual([]);
    expect(parseOrModels({ data: "no" })).toEqual([]);
  });

  it("parses a real-shaped item", () => {
    const data = {
      data: [
        {
          id: "deepseek/deepseek-v4.1-flash",
          name: "DeepSeek: DeepSeek V4.1 Flash",
          context_length: 1048576,
          architecture: {
            input_modalities: ["text", "image"],
            output_modalities: ["text"],
          },
          pricing: { prompt: "0.00000015", completion: "0.0000006" },
        },
      ],
    };
    expect(parseOrModels(data)).toEqual([
      {
        id: "deepseek/deepseek-v4.1-flash",
        name: "DeepSeek V4.1 Flash",
        maker: "DeepSeek",
        pictures: true,
        free: false,
        priceIn: 0.15,
        priceOut: 0.6,
        context: 1048576,
      },
    ]);
  });

  it("skips items without id, bad id, and repeated id", () => {
    const data = {
      data: [
        { name: "no id" },
        item({ id: "has space" }),
        item({ id: "a/1" }),
        item({ id: "a/1" }),
      ],
    };
    const out = parseOrModels(data);
    expect(out.map((m) => m.id)).toEqual(["a/1"]);
  });

  it("skips output_modalities without text", () => {
    const data = {
      data: [
        item({
          id: "x/y",
          architecture: {
            input_modalities: ["text"],
            output_modalities: ["image"],
          },
        }),
      ],
    };
    expect(parseOrModels(data)).toEqual([]);
  });

  it("keeps item when output_modalities missing", () => {
    const data = {
      data: [item({ id: "x/y", architecture: { input_modalities: ["text"] } })],
    };
    expect(parseOrModels(data).length).toBe(1);
  });

  it("name without colon uses id maker", () => {
    const data = { data: [item({ id: "meta-llama/x", name: "Llama Thing" })] };
    const m = parseOrModels(data)[0];
    expect(m.name).toBe("Llama Thing");
    expect(m.maker).toBe("Meta-llama");
  });

  it("missing name uses id parts", () => {
    const data = { data: [item({ id: "meta-llama/x", name: undefined })] };
    const m = parseOrModels(data)[0];
    expect(m.name).toBe("x");
    expect(m.maker).toBe("Meta-llama");
  });

  it("id without slash gives empty maker", () => {
    const data = { data: [item({ id: "solo", name: undefined })] };
    const m = parseOrModels(data)[0];
    expect(m.name).toBe("solo");
    expect(m.maker).toBe("");
  });

  it("cuts name to 80 characters", () => {
    const long = "a".repeat(100);
    const data = { data: [item({ id: "x/y", name: long })] };
    expect(parseOrModels(data)[0].name.length).toBe(80);
  });

  it("-1 prices give null and not free", () => {
    const data = {
      data: [item({ id: "openrouter/auto", pricing: { prompt: "-1", completion: "-1" } })],
    };
    const m = parseOrModels(data)[0];
    expect(m.priceIn).toBeNull();
    expect(m.priceOut).toBeNull();
    expect(m.free).toBe(false);
  });

  it("free when both prices are 0", () => {
    const data = {
      data: [item({ id: "x/y", pricing: { prompt: "0", completion: "0" } })],
    };
    expect(parseOrModels(data)[0].free).toBe(true);
  });

  it("pictures false when no image modality", () => {
    const data = {
      data: [
        item({
          id: "x/y",
          architecture: {
            input_modalities: ["text"],
            output_modalities: ["text"],
          },
        }),
      ],
    };
    expect(parseOrModels(data)[0].pictures).toBe(false);
  });

  it("context null when not positive finite", () => {
    const data = { data: [item({ id: "x/y", context_length: 0 })] };
    expect(parseOrModels(data)[0].context).toBeNull();
  });
});

describe("idsFrom", () => {
  it("collects valid ids in order without repeats", () => {
    const data = {
      data: [
        { name: "no id" },
        item({ id: "has space" }),
        item({ id: "a/1" }),
        item({ id: "b/2" }),
        item({ id: "a/1" }),
      ],
    };
    expect(idsFrom(data)).toEqual(["a/1", "b/2"]);
  });

  it("[] for non-object", () => {
    expect(idsFrom(null)).toEqual([]);
    expect(idsFrom({ data: "x" })).toEqual([]);
  });
});

describe("priceLabel", () => {
  it("free", () => {
    expect(priceLabel(model({ free: true }))).toBe("Free");
  });

  it("price varies when null", () => {
    expect(priceLabel(model({ priceIn: null }))).toBe("Price varies");
    expect(priceLabel(model({ priceOut: null }))).toBe("Price varies");
  });

  it("0.15 and 0.6", () => {
    expect(priceLabel(model({ priceIn: 0.15, priceOut: 0.6 }))).toBe(
      "$0.15 in · $0.60 out per 1M tokens"
    );
  });

  it("3 and 15", () => {
    expect(priceLabel(model({ priceIn: 3, priceOut: 15 }))).toBe(
      "$3.00 in · $15.00 out per 1M tokens"
    );
  });

  it("0.003 and 0.006", () => {
    expect(priceLabel(model({ priceIn: 0.003, priceOut: 0.006 }))).toBe(
      "$0.0030 in · $0.0060 out per 1M tokens"
    );
  });

  it("0 and 0.6", () => {
    expect(priceLabel(model({ priceIn: 0, priceOut: 0.6 }))).toBe(
      "$0.00 in · $0.60 out per 1M tokens"
    );
  });
});

describe("searchModels", () => {
  const models = [
    model({ id: "openai/gpt-6-luna", name: "GPT-6 Luna", maker: "OpenAI" }),
    model({ id: "anthropic/claude-opus", name: "Claude Opus", maker: "Anthropic" }),
    model({ id: "anthropic/claude-haiku", name: "Claude Haiku", maker: "Anthropic" }),
  ];

  it("empty query returns same list", () => {
    expect(searchModels(models, "  ")).toBe(models);
  });

  it("gpt finds by id", () => {
    expect(searchModels(models, "gpt").map((m) => m.id)).toEqual(["openai/gpt-6-luna"]);
  });

  it("claude opus finds only both words", () => {
    expect(searchModels(models, "claude opus").map((m) => m.id)).toEqual([
      "anthropic/claude-opus",
    ]);
  });

  it("OPENAI finds by maker", () => {
    expect(searchModels(models, "OPENAI").map((m) => m.id)).toEqual([
      "openai/gpt-6-luna",
    ]);
  });

  it("zzz finds none", () => {
    expect(searchModels(models, "zzz")).toEqual([]);
  });
});

describe("groupModels", () => {
  it("splits into recent, popular, rest", () => {
    const models = [
      model({ id: "a/1" }),
      model({ id: "b/2" }),
      model({ id: "c/3" }),
      model({ id: "d/4" }),
      model({ id: "openrouter/auto" }),
    ];
    const groups = groupModels(models, ["b/2"], ["a/1", "b/2", "c/3"]);
    expect(groups.recent.map((m) => m.id)).toEqual(["b/2"]);
    expect(groups.popular.map((m) => m.id)).toEqual([
      "openrouter/auto",
      "a/1",
      "c/3",
    ]);
    expect(groups.rest.map((m) => m.id)).toEqual(["d/4"]);
  });

  it("ignores ids not in models", () => {
    const models = [model({ id: "a/1" })];
    const groups = groupModels(models, ["missing"], ["missing2"]);
    expect(groups.recent).toEqual([]);
    expect(groups.popular).toEqual([]);
    expect(groups.rest.map((m) => m.id)).toEqual(["a/1"]);
  });
});
