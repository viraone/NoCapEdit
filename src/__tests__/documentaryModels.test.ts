import { describe, expect, it, vi, afterEach } from "vitest";
import { writeDocumentaryScript } from "@/lib/documentary/ai";
import { DEFAULT_AI_SETTINGS, type AiSettings } from "@/lib/edit/aiHighlights";

const settings = (patch: Partial<AiSettings>): AiSettings => ({ ...DEFAULT_AI_SETTINGS, ...patch });
const cues = [{ start: 0, end: 1, text: "hello" }];
const goodScript = JSON.stringify({ title: "T", scenes: [{ kind: "title", heading: "H", lines: [], narration: "N" }, { kind: "credits", heading: "C", lines: [], narration: "C" }] });
const goodReply = { content: [{ type: "text", text: goodScript }] };
const openAiReply = { choices: [{ message: { content: goodScript } }] };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("documentaryModels", () => {
  it("Claude request has no temperature and max_tokens 16000", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => goodReply });
    vi.stubGlobal("fetch", fetchMock);
    await writeDocumentaryScript("t", cues, { settings: settings({ provider: "anthropic", anthropicKey: "k" }), minutes: 1, language: "en" });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.temperature).toBeUndefined();
    expect(body.max_tokens).toBe(16000);
  });

  it("OpenAI retries without temperature on 400", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ status: 400, text: async () => "Unsupported value: 'temperature' does not support 0.5 with this model." })
      .mockResolvedValueOnce({ ok: true, json: async () => openAiReply });
    vi.stubGlobal("fetch", fetchMock);
    await writeDocumentaryScript("t", cues, { settings: settings({ provider: "openai", apiKey: "k", apiBase: "https://api.openai.com/v1" }), minutes: 1, language: "en" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).temperature).toBeDefined();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).temperature).toBeUndefined();
  });

  it("OpenAI rejects on 400 with bad model", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: 400, text: async () => "bad model" });
    vi.stubGlobal("fetch", fetchMock);
    await expect(writeDocumentaryScript("t", cues, { settings: settings({ provider: "openai", apiKey: "k", apiBase: "https://api.openai.com/v1" }), minutes: 1, language: "en" })).rejects.toThrow(/400/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
