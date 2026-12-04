import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_AI_SETTINGS, findAiHighlights, loadAiSettings, type AiSettings } from "@/lib/edit/aiHighlights";
import { QWEN_BASE } from "@/lib/ai/keyProviders";
import type { CaptionCue } from "@/lib/models/project";
import type { Sentence } from "@/lib/edit/highlights";

const sentences: Sentence[] = Array.from({ length: 10 }, (_, i) => ({ text: `Sentence ${i}.`, start: i * 5, end: i * 5 + 5, words: 2 }));
const opts = { count: 5, minSeconds: 15, maxSeconds: 30 };
const cues: CaptionCue[] = sentences.map((s, i) => ({ id: `c${i}`, start: s.start, end: s.end, text: s.text }));

describe("AI Reels Providers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("Loading old settings", () => {
    const store = new Map<string, string>();
    const localStorageMock = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };

    it("loads old DeepSeek models as deepseek-flash", () => {
      vi.stubGlobal("localStorage", localStorageMock);
      store.set("reelflow.ai", JSON.stringify({ provider: "deepseek", deepseekModel: "deepseek-chat" }));
      expect(loadAiSettings().deepseekModel).toBe("deepseek-flash");
      
      store.set("reelflow.ai", JSON.stringify({ provider: "deepseek", deepseekModel: "deepseek-reasoner" }));
      expect(loadAiSettings().deepseekModel).toBe("deepseek-flash");

      store.set("reelflow.ai", JSON.stringify({ provider: "deepseek", deepseekModel: "deepseek-flash" }));
      expect(loadAiSettings().deepseekModel).toBe("deepseek-flash");
      
      store.clear();
    });
  });

  describe("DeepSeek Request", () => {
    const dsSettings: AiSettings = { ...DEFAULT_AI_SETTINGS, provider: "deepseek", deepseekKey: "sk-ds", deepseekModel: "deepseek-chat" };
    const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

    it("sends deepseek-flash with thinking disabled", async () => {
      const fetchMock = vi.fn(async () => answer(JSON.stringify({ clips: [] })));
      vi.stubGlobal("fetch", fetchMock);
      
      await findAiHighlights(cues, { settings: dsSettings, ...opts });
      
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe("https://api.deepseek.com/chat/completions");
      const body = JSON.parse(String(init.body));
      expect(body.model).toBe("deepseek-flash");
      expect(body.thinking).toEqual({ type: "disabled" });
      // Should not have enable_thinking
      expect(body.enable_thinking).toBeUndefined();
    });
  });

  describe("Qwen Request", () => {
    const qwenSettings: AiSettings = { ...DEFAULT_AI_SETTINGS, provider: "openai", apiBase: QWEN_BASE, apiKey: "sk-qwen", apiModel: "qwen-max" };
    const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

    it("sends enable_thinking false and json_object format", async () => {
      const fetchMock = vi.fn(async () => answer(JSON.stringify({ clips: [] })));
      vi.stubGlobal("fetch", fetchMock);
      
      await findAiHighlights(cues, { settings: qwenSettings, ...opts });
      
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe(`${QWEN_BASE.replace(/\/+$/, "")}/chat/completions`);
      const body = JSON.parse(String(init.body));
      expect(body.enable_thinking).toBe(false);
      expect(body.response_format).toEqual({ type: "json_object" });
      expect(body.thinking).toBeUndefined();
      
      // Check message contains JSON
      const userMsg = body.messages.find((m: { role: string }) => m.role === "user");
      expect(userMsg.content).toContain("JSON");
    });
  });

  describe("OpenAI Request (Unchanged)", () => {
    const openaiSettings: AiSettings = { ...DEFAULT_AI_SETTINGS, provider: "openai", apiBase: "https://api.openai.com/v1", apiKey: "sk-openai", apiModel: "gpt-4o" };
    const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

    it("sends json_schema and no extra fields", async () => {
      const fetchMock = vi.fn(async () => answer(JSON.stringify({ clips: [] })));
      vi.stubGlobal("fetch", fetchMock);
      
      await findAiHighlights(cues, { settings: openaiSettings, ...opts });
      
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe("https://api.openai.com/v1/chat/completions");
      const body = JSON.parse(String(init.body));
      expect(body.response_format.type).toBe("json_schema");
      expect(body.thinking).toBeUndefined();
      expect(body.enable_thinking).toBeUndefined();
    });
  });
});
