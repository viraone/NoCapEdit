import { describe, expect, it } from "vitest";
import { PRODUCT_LOOK, productMessages, parseProductBox } from "../../desktop/lib/productBox.mjs";

describe("PRODUCT_LOOK", () => {
  it("is the expected string", () => {
    expect(PRODUCT_LOOK).toBe("a white plastic air purifier, rounded like a bowl or lid, attached to the edge of a litter box");
  });
});

describe("productMessages", () => {
  it("returns one user message with text then image_url", () => {
    const frame = { time: 1.5, jpeg: "data:image/jpeg;base64,AAA" };
    const result = productMessages(frame);
    expect(result).toHaveLength(1);
    expect(result[0].role).toBe("user");
    const content = result[0].content;
    expect(content).toHaveLength(2);
    expect(content[0].type).toBe("text");
    expect(content[0].text).toContain(PRODUCT_LOOK);
    expect(content[1].type).toBe("image_url");
    expect(content[1].image_url?.url).toBe("data:image/jpeg;base64,AAA");
  });

  it("uses a custom look in the text", () => {
    const frame = { time: 0, jpeg: "data:image/jpeg;base64,BBB" };
    const result = productMessages(frame, "a red widget");
    expect(result[0].content[0].text).toContain("a red widget");
    expect(result[0].content[0].text).not.toContain(PRODUCT_LOOK);
  });
});

describe("parseProductBox", () => {
  it("reads a fenced Format A reply", () => {
    const content = "```json\n{\"seen\": true, \"left\": 0.12, \"right\": 0.37, \"top\": 0.21, \"bottom\": 0.44}\n```";
    expect(parseProductBox(content)).toEqual({ seen: true, left: 0.12, right: 0.37, top: 0.21, bottom: 0.44 });
  });

  it("reads seen false", () => {
    expect(parseProductBox("{\"seen\": false}")).toEqual({ seen: false });
  });

  it("reads a Format B array", () => {
    const content = "[{\"bbox_2d\":[123,212,375,422],\"label\":\"air purifier\"}]";
    expect(parseProductBox(content)).toEqual({ seen: true, left: 0.123, top: 0.212, right: 0.375, bottom: 0.422 });
  });

  it("picks the matching label among several objects", () => {
    const content = "[{\"bbox_2d\":[10,10,20,20],\"label\":\"power outlet\"},{\"bbox_2d\":[123,212,375,422],\"label\":\"air purifier\"}]";
    expect(parseProductBox(content)).toEqual({ seen: true, left: 0.123, top: 0.212, right: 0.375, bottom: 0.422 });
  });

  it("returns null for nonsense", () => {
    expect(parseProductBox("no idea")).toBeNull();
  });

  it("returns null when right <= left", () => {
    expect(parseProductBox("{\"seen\": true, \"left\": 0.5, \"right\": 0.4, \"top\": 0.1, \"bottom\": 0.5}")).toBeNull();
  });

  it("returns seen false for a full-scene box", () => {
    expect(parseProductBox("{\"seen\": true, \"left\": 0, \"right\": 1, \"top\": 0, \"bottom\": 1}")).toEqual({ seen: false });
  });

  it("returns seen false for a tiny box", () => {
    expect(parseProductBox("{\"seen\": true, \"left\": 0.1, \"right\": 0.11, \"top\": 0.1, \"bottom\": 0.11}")).toEqual({ seen: false });
  });

  it("reads Format A numbers above 1 as 0..1000 scale", () => {
    expect(parseProductBox("{\"seen\": true, \"left\": 120, \"right\": 370, \"top\": 210, \"bottom\": 440}")).toEqual({ seen: true, left: 0.12, right: 0.37, top: 0.21, bottom: 0.44 });
  });
});

describe("parseProductBox: close-ups", () => {
  it("keeps a product that fills most of the picture (real frame, 62% of it)", () => {
    const raw = '{"seen": true, "left": 0.201, "right": 0.861, "top": 0.0, "bottom": 0.944}';
    expect(parseProductBox(raw)).toEqual({ seen: true, left: 0.201, right: 0.861, top: 0, bottom: 0.944 });
  });

  it("still calls a box over 85% of the picture the whole scene", () => {
    const raw = '{"seen": true, "left": 0.02, "right": 0.98, "top": 0.02, "bottom": 0.98}';
    expect(parseProductBox(raw)).toEqual({ seen: false });
  });
});
