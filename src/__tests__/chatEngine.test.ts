import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHAT_ENGINE_KEY, loadChatEngine, saveChatEngine, subscribeChatEngine } from "@/lib/chat/chatEngine";

const fake = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => {
      m.set(k, v);
    },
  };
};

beforeEach(() => {
  vi.stubGlobal("localStorage", fake());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("chatEngine", () => {
  it("returns deepseek when nothing is saved", () => {
    expect(loadChatEngine()).toBe("deepseek");
  });

  it("returns studio after saving studio", () => {
    saveChatEngine("studio");
    expect(loadChatEngine()).toBe("studio");
  });

  it("returns deepseek for an invalid stored value", () => {
    localStorage.setItem(CHAT_ENGINE_KEY, "other");
    expect(loadChatEngine()).toBe("deepseek");
  });

  it("calls subscribed listener on save and not after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeChatEngine(listener);

    saveChatEngine("studio");
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    saveChatEngine("deepseek");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("handles missing localStorage gracefully", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(loadChatEngine()).toBe("deepseek");
    expect(() => saveChatEngine("studio")).not.toThrow();
  });
});
