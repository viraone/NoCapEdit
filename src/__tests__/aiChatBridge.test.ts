import { describe, it, expect, afterEach, vi } from "vitest";
import { chatAvailable, coachAvailable, onWebsite, aiName, askChat } from "@/lib/chat/chatBridge";

describe("chatBridge", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("no window: chatAvailable false, onWebsite false", () => {
    // Ensure window is undefined
    vi.stubGlobal("window", undefined);
    expect(chatAvailable()).toBe(false);
    expect(onWebsite()).toBe(false);
  });

  it("window {} (website): chatAvailable true, coachAvailable true, onWebsite true, aiName 'The AI'", () => {
    const localStorageMock = {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    };
    vi.stubGlobal("window", { localStorage: localStorageMock });
    
    expect(chatAvailable()).toBe(true);
    expect(coachAvailable()).toBe(true);
    expect(onWebsite()).toBe(true);
    expect(aiName()).toBe("The AI");
  });

  it("window {nocapDesktop: {}}: chatAvailable false, onWebsite false, aiName 'The Mac Studio'", () => {
    vi.stubGlobal("window", { nocapDesktop: {} });
    
    expect(chatAvailable()).toBe(false);
    expect(onWebsite()).toBe(false);
    expect(aiName()).toBe("The Mac Studio");
  });

  it("window {nocapDesktop:{caption:{chat: ...}}}: askChat uses that function", async () => {
    const mockChat = vi.fn(async () => ({ reply: "x", by: "Mac Studio" }));
    vi.stubGlobal("window", { 
      nocapDesktop: { 
        caption: { 
          chat: mockChat 
        } 
      } 
    });
    
    const result = await askChat({ facts: "", turns: [] });
    expect(mockChat).toHaveBeenCalled();
    expect(result).toEqual({ reply: "x", by: "Mac Studio" });
  });
});
