import { afterEach, describe, expect, it } from "vitest";
import { askProduct, productAvailable } from "@/lib/chat/chatBridge";

type WindowWithNocap = {
  window?: {
    nocapDesktop?: {
      caption?: {
        product?: (ask: { frame: { time: number; jpeg: string }; look?: string }) => Promise<unknown>;
      };
    };
  };
};

type Caption = NonNullable<NonNullable<WindowWithNocap["window"]>["nocapDesktop"]>["caption"];

function setWindow(caption: Caption) {
  (globalThis as unknown as WindowWithNocap).window = {
    nocapDesktop: { caption },
  };
}

afterEach(() => {
  delete (globalThis as unknown as WindowWithNocap).window;
});

describe("chatBridge product", () => {
  it("reports unavailable and returns null when there is no window", async () => {
    expect(productAvailable()).toBe(false);
    await expect(askProduct({ time: 1, jpeg: "data:image/jpeg;base64,AA" })).resolves.toBeNull();
  });

  it("reports available and returns the reply when product is present", async () => {
    setWindow({
      product: async () => ({ ok: true, reply: { seen: false }, by: "Mac Studio" }),
    });
    expect(productAvailable()).toBe(true);
    await expect(askProduct({ time: 1, jpeg: "data:image/jpeg;base64,AA" })).resolves.toEqual({ seen: false });
  });

  it("returns a full sight reply as-is", async () => {
    const reply = { seen: true, left: 0.1, right: 0.3, top: 0.2, bottom: 0.4 };
    setWindow({
      product: async () => ({ ok: true, reply, by: "Mac Studio" }),
    });
    await expect(askProduct({ time: 1, jpeg: "data:image/jpeg;base64,AA" })).resolves.toEqual(reply);
  });

  it("returns null when the answer is not ok", async () => {
    setWindow({
      product: async () => ({ ok: false, why: "x" }),
    });
    await expect(askProduct({ time: 1, jpeg: "data:image/jpeg;base64,AA" })).resolves.toBeNull();
  });

  it("returns null when the product function throws", async () => {
    setWindow({
      product: async () => {
        throw new Error("boom");
      },
    });
    await expect(askProduct({ time: 1, jpeg: "data:image/jpeg;base64,AA" })).resolves.toBeNull();
  });
});
