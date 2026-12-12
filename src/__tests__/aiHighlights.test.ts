import { afterEach, describe, expect, it, vi } from "vitest";
import { activeModel, anthropicRequestBody, buildAiPrompt, geminiRequestBody, parseGeminiClips, toGeminiSchema, clipsToHighlights, contextFor, DEFAULT_AI_SETTINGS, findAiHighlights, isCloudProvider, listGeminiModels, loadAiSettings, openAiRequestBody, parseAnthropicClips, parseClips, salvageClips, transcriptLines, type AiClip, type AiSettings } from "@/lib/edit/aiHighlights";
import type { Sentence } from "@/lib/edit/highlights";
import type { CaptionCue } from "@/lib/models/project";

/** Ten 5-second sentences back to back: line i spans [i*5, i*5+5). */
const sentences: Sentence[] = Array.from({ length: 10 }, (_, i) => ({ text: `Sentence ${i}.`, start: i * 5, end: i * 5 + 5, words: 2 }));
const opts = { count: 5, minSeconds: 15, maxSeconds: 30 };
const clip = (startLine: number, endLine: number, score = 5, extra: Partial<AiClip> = {}): AiClip => ({ startLine, endLine, score, title: `T${startLine}`, hook: "h", reason: "r", ...extra });

describe("transcriptLines / buildAiPrompt", () => {
  it("numbers each sentence with its start-end seconds", () => {
    expect(transcriptLines(sentences.slice(0, 2))).toBe("[0] 0.0-5.0 Sentence 0.\n[1] 5.0-10.0 Sentence 1.");
  });
  it("puts the count and the length window in the request", () => {
    const { user, system } = buildAiPrompt(sentences, { count: 4, minSeconds: 18, maxSeconds: 48 });
    expect(user).toContain("Pick the 4 best clips");
    expect(user).toContain("between 18 and 48 seconds");
    expect(system).toMatch(/Never pick intros, outros/);
  });
  it("adds the cat-first guidance only for the TikTok platform", () => {
    const tiktok = buildAiPrompt(sentences, { count: 4, minSeconds: 18, maxSeconds: 48, platform: "tiktok" });
    expect(tiktok.system).toContain("not mainly about the product");
    expect(tiktok.system).toContain("something happens");
    const plain = buildAiPrompt(sentences, { count: 4, minSeconds: 18, maxSeconds: 48 });
    expect(plain.system).not.toContain("not mainly about the product");
    expect(plain.system).not.toContain("something happens");
  });
});

describe("clipsToHighlights", () => {
  it("keeps a valid clip and orders the result best first", () => {
    const out = clipsToHighlights([clip(0, 3, 6), clip(5, 8, 9)], sentences, opts);
    expect(out.map((h) => [h.start, h.end, h.score])).toEqual([
      [25, 45, 9],
      [0, 20, 6],
    ]);
    expect(out[0].title).toBe("T5");
    expect(out[0].text).toBe("Sentence 5. Sentence 6. Sentence 7. Sentence 8.");
  });
  it("extends a clip that is too short and trims one that is too long", () => {
    expect(clipsToHighlights([clip(2, 2)], sentences, opts)[0]).toMatchObject({ start: 10, end: 25 });
    expect(clipsToHighlights([clip(0, 9)], sentences, opts)[0]).toMatchObject({ start: 0, end: 30 });
  });
  it("drops out-of-range, reversed and overlapping clips", () => {
    const out = clipsToHighlights([clip(-1, 2), clip(4, 99), clip(6, 3), clip(0, 3, 8), clip(2, 5, 7)], sentences, opts);
    expect(out.map((h) => [h.start, h.end])).toEqual([[0, 20]]);
  });
  it("does not stretch a clip across a long pause", () => {
    const gappy: Sentence[] = [
      { text: "a", start: 0, end: 5, words: 1 },
      { text: "b", start: 20, end: 25, words: 1 },
    ];
    expect(clipsToHighlights([clip(0, 0)], gappy, opts)).toEqual([]);
  });
  it("caps the result at the requested count", () => {
    expect(clipsToHighlights([clip(0, 2), clip(3, 5), clip(6, 8)], sentences, { ...opts, count: 2 })).toHaveLength(2);
  });
});

describe("contextFor", () => {
  it("asks for enough context in 4k steps, between 8k and 32k", () => {
    expect(contextFor(1000)).toBe(8192);
    expect(contextFor(9000)).toBe(12288);
    expect(contextFor(40000)).toBe(32768);
  });
});

describe("findAiHighlights", () => {
  afterEach(() => vi.unstubAllGlobals());
  const cues: CaptionCue[] = sentences.map((s, i) => ({ id: `c${i}`, start: s.start, end: s.end, text: s.text }));
  const settings: AiSettings = { ...DEFAULT_AI_SETTINGS, endpoint: "http://localhost:11434/", model: "qwen3.8:27b" };

  /** A streamed Ollama /api/chat reply that spells the JSON out in small pieces. */
  function ollamaStream(json: string): Response {
    const pieces: string[] = [];
    for (let i = 0; i < json.length; i += 7) pieces.push(json.slice(i, i + 7));
    const lines = [...pieces.map((p) => JSON.stringify({ message: { content: p }, done: false })), JSON.stringify({ done: true })];
    const body = new ReadableStream({
      start(c) {
        for (const l of lines) c.enqueue(new TextEncoder().encode(l + "\n"));
        c.close();
      },
    });
    return new Response(body, { status: 200 });
  }

  it("posts the transcript with the schema and turns the streamed answer into highlights", async () => {
    const fetchMock = vi.fn(async () => ollamaStream(JSON.stringify({ clips: [clip(1, 4, 8, { title: "Best bit" })] })));
    vi.stubGlobal("fetch", fetchMock);
    const progress: string[] = [];
    const out = await findAiHighlights(cues, { settings, ...opts, onProgress: (m) => progress.push(m) });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ start: 5, end: 25, title: "Best bit", score: 8 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://localhost:11434/api/chat");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ model: "qwen3.8:27b", stream: true, think: false });
    expect(body.format.required).toEqual(["clips"]);
    expect(body.messages[1].content).toContain("[3] 15.0-20.0 Sentence 3.");
    expect(progress[0]).toContain("qwen3.8:27b");
  });

  it("explains an unreachable server and a missing model", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await expect(findAiHighlights(cues, { settings, ...opts })).rejects.toThrow(/Couldn't reach Ollama at http:\/\/localhost:11434/);
    vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":"model \\"nope\\" not found"}', { status: 404 })));
    await expect(findAiHighlights(cues, { settings: { ...settings, model: "nope" }, ...opts })).rejects.toThrow("ollama pull nope");
  });

  it("reports a cancel as an AbortError and refuses a transcript with too little speech", async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new DOMException("aborted", "AbortError"))));
    await expect(findAiHighlights(cues, { settings, ...opts, signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    await expect(findAiHighlights(cues.slice(0, 2), { settings, ...opts })).rejects.toThrow(/too short to cut reels|enough speech/);
  });

  describe("OpenAI-compatible provider", () => {
    const cloud: AiSettings = { ...settings, provider: "openai", apiBase: "https://api.example.com/v1/", apiKey: "sk-test", apiModel: "gpt-4o-mini" };
    const answer = (content: string, status = 200) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status });

    it("posts the transcript as a chat completion with the schema and the user's key", async () => {
      const fetchMock = vi.fn(async () => answer(JSON.stringify({ clips: [clip(1, 4, 8, { title: "Best bit" })] })));
      vi.stubGlobal("fetch", fetchMock);
      const progress: string[] = [];
      const out = await findAiHighlights(cues, { settings: cloud, ...opts, onProgress: (m) => progress.push(m) });
      expect(out[0]).toMatchObject({ start: 5, end: 25, title: "Best bit", score: 8 });
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe("https://api.example.com/v1/chat/completions");
      expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");
      const body = JSON.parse(String(init.body));
      expect(body.model).toBe("gpt-4o-mini");
      expect(body.response_format.type).toBe("json_schema");
      expect(body.messages[1].content).toContain("[3] 15.0-20.0 Sentence 3.");
      expect(progress[0]).toContain("gpt-4o-mini");
      expect(progress[0]).toContain("api.example.com");
    });

    it("falls back to json_object when the API has no structured outputs, and reads fenced JSON", async () => {
      const fenced = "```json\n" + JSON.stringify({ clips: [clip(1, 4, 7)] }) + "\n```";
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('{"error":{"message":"response_format json_schema is not supported"}}', { status: 400 }))
        .mockResolvedValueOnce(answer(fenced));
      vi.stubGlobal("fetch", fetchMock);
      const out = await findAiHighlights(cues, { settings: cloud, ...opts });
      expect(out).toHaveLength(1);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const second = JSON.parse(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body));
      expect(second.response_format).toEqual({ type: "json_object" });
      expect(second.messages[1].content).toContain('{"clips":[');
    });

    it("explains a rejected key, a missing model and a missing key", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
      await expect(findAiHighlights(cues, { settings: cloud, ...opts })).rejects.toThrow(/API key was rejected/);
      vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 404 })));
      await expect(findAiHighlights(cues, { settings: cloud, ...opts })).rejects.toThrow(/"gpt-4o-mini" wasn't found/);
      vi.stubGlobal("fetch", vi.fn());
      await expect(findAiHighlights(cues, { settings: { ...cloud, apiKey: "" }, ...opts })).rejects.toThrow(/Add your API key/);
    });

    it("retries without temperature when the model rejects it", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('{"error":{"message":"Unsupported value: \'temperature\' does not support 0.2 with this model. Only the default (1) value is supported."}}', { status: 400 }))
        .mockResolvedValueOnce(answer(JSON.stringify({ clips: [clip(1, 4, 8, { title: "No temp" })] })));
      vi.stubGlobal("fetch", fetchMock);
      const out = await findAiHighlights(cues, { settings: cloud, ...opts });
      expect(out[0]).toMatchObject({ title: "No temp" });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const first = JSON.parse(String((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body));
      expect(first.temperature).toBe(0.2);
      const second = JSON.parse(String((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body));
      expect(second.temperature).toBeUndefined();
    });

    it("handles response_format then temperature in sequence", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('{"error":{"message":"response_format json_schema is not supported"}}', { status: 400 }))
        .mockResolvedValueOnce(new Response('{"error":{"message":"Unsupported value: \'temperature\' does not support 0.2 with this model."}}', { status: 400 }))
        .mockResolvedValueOnce(answer(JSON.stringify({ clips: [clip(1, 4, 7, { title: "Both fixed" })] })));
      vi.stubGlobal("fetch", fetchMock);
      const out = await findAiHighlights(cues, { settings: cloud, ...opts });
      expect(out[0]).toMatchObject({ title: "Both fixed" });
      expect(fetchMock).toHaveBeenCalledTimes(3);
      const third = JSON.parse(String((fetchMock.mock.calls[2] as unknown as [string, RequestInit])[1].body));
      expect(third.response_format).toEqual({ type: "json_object" });
      expect(third.temperature).toBeUndefined();
    });

    it("handles temperature then response_format in sequence", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('{"error":{"message":"Unsupported value: \'temperature\' does not support 0.2 with this model."}}', { status: 400 }))
        .mockResolvedValueOnce(new Response('{"error":{"message":"response_format json_schema is not supported"}}', { status: 400 }))
        .mockResolvedValueOnce(answer(JSON.stringify({ clips: [clip(1, 4, 7, { title: "Temp first" })] })));
      vi.stubGlobal("fetch", fetchMock);
      const out = await findAiHighlights(cues, { settings: cloud, ...opts });
      expect(out[0]).toMatchObject({ title: "Temp first" });
      expect(fetchMock).toHaveBeenCalledTimes(3);
      const third = JSON.parse(String((fetchMock.mock.calls[2] as unknown as [string, RequestInit])[1].body));
      expect(third.response_format).toEqual({ type: "json_object" });
      expect(third.temperature).toBeUndefined();
    });

    it("gives a plain error for an unrelated 400", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"message":"bad model"}}', { status: 400 })));
      await expect(findAiHighlights(cues, { settings: cloud, ...opts })).rejects.toThrow(/bad model/);
    });

    it("does not retry the same problem twice", async () => {
      const tempErr = () => new Response('{"error":{"message":"Unsupported value: \'temperature\' does not support 0.2 with this model."}}', { status: 400 });
      const fetchMock = vi.fn().mockResolvedValueOnce(tempErr()).mockResolvedValueOnce(tempErr());
      vi.stubGlobal("fetch", fetchMock);
      await expect(findAiHighlights(cues, { settings: cloud, ...opts })).rejects.toThrow(/temperature/);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

  });

  describe("Anthropic provider", () => {
    const claude: AiSettings = { ...settings, provider: "anthropic", anthropicKey: "sk-ant-test", anthropicModel: "claude-sonnet-5-5" };
    const toolAnswer = (input: unknown, status = 200) => new Response(JSON.stringify({ content: [{ type: "tool_use", name: "clips", input }] }), { status });

    it("posts the transcript to the Messages API with auto tool_choice and no temperature", async () => {
      const fetchMock = vi.fn(async () => toolAnswer({ clips: [clip(1, 4, 9, { title: "Best bit" })] }));
      vi.stubGlobal("fetch", fetchMock);
      const progress: string[] = [];
      const out = await findAiHighlights(cues, { settings: claude, ...opts, onProgress: (m) => progress.push(m) });
      expect(out[0]).toMatchObject({ start: 5, end: 25, title: "Best bit", score: 9 });
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe("https://api.anthropic.com/v1/messages");
      const headers = init.headers as Record<string, string>;
      expect(headers["x-api-key"]).toBe("sk-ant-test");
      expect(headers["anthropic-version"]).toBe("2023-06-01");
      expect(headers["anthropic-dangerous-direct-browser-access"]).toBe("true");
      const body = JSON.parse(String(init.body));
      expect(body.model).toBe("claude-sonnet-5-5");
      expect(body.temperature).toBeUndefined();
      expect(body.top_p).toBeUndefined();
      expect(body.top_k).toBeUndefined();
      expect(body.tool_choice).toEqual({ type: "auto" });
      expect(body.max_tokens).toBeGreaterThanOrEqual(16000);
      expect(body.tools[0].input_schema.required).toEqual(["clips"]);
      expect(body.system).toContain("clips");
      expect(body.system).toContain("Answer by calling the \"clips\" tool exactly once.");
      expect(body.messages[0].content).toContain("[3] 15.0-20.0 Sentence 3.");
      expect(progress[0]).toContain("claude-sonnet-5-5");
    });

    it("reads a thinking block then tool_use reply", async () => {
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({
        content: [
          { type: "thinking", thinking: "Let me pick the best clips..." },
          { type: "tool_use", name: "clips", input: { clips: [clip(1, 4, 9, { title: "Best bit" })] } },
        ],
        stop_reason: "tool_use",
      }), { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);
      const out = await findAiHighlights(cues, { settings: claude, ...opts });
      expect(out[0]).toMatchObject({ start: 5, end: 25, title: "Best bit", score: 9 });
    });

    it("reads fenced JSON text when the model skipped the tool", async () => {
      const fetchMock = vi.fn(async () => new Response(JSON.stringify({
        content: [
          { type: "text", text: '```json\n{"clips":[{"startLine":1,"endLine":4,"title":"Best bit","hook":"h","reason":"r","score":7}]}\n```' },
        ],
        stop_reason: "end_turn",
      }), { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);
      const out = await findAiHighlights(cues, { settings: claude, ...opts });
      expect(out[0]).toMatchObject({ start: 5, end: 25, title: "Best bit", score: 7 });
    });

    it("explains max_tokens and refusal stop reasons", async () => {
      expect(() => parseAnthropicClips({ content: [], stop_reason: "max_tokens" })).toThrow(/ran out of room/);
      expect(() => parseAnthropicClips({ content: [], stop_reason: "refusal" })).toThrow(/declined to answer/);
    });

    it("reads a text answer when the model skipped the tool, and explains errors", async () => {
      expect(parseAnthropicClips({ content: [{ type: "text", text: '{"clips":[{"startLine":1,"endLine":2,"score":5}]}' }] })).toHaveLength(1);
      vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"type":"authentication_error","message":"invalid x-api-key"}}', { status: 401 })));
      await expect(findAiHighlights(cues, { settings: claude, ...opts })).rejects.toThrow(/rejected the API key/);
      vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"type":"not_found_error","message":"model: nope"}}', { status: 404 })));
      await expect(findAiHighlights(cues, { settings: { ...claude, anthropicModel: "nope" }, ...opts })).rejects.toThrow(/"nope" wasn't found/);
      vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"type":"invalid_request_error","message":"max_tokens too large"}}', { status: 400 })));
      await expect(findAiHighlights(cues, { settings: claude, ...opts })).rejects.toThrow(/400: max_tokens too large/);
      vi.stubGlobal("fetch", vi.fn());
      await expect(findAiHighlights(cues, { settings: { ...claude, anthropicKey: "" }, ...opts })).rejects.toThrow(/Anthropic API key/);
      expect(anthropicRequestBody("m", "sys", "usr").max_tokens).toBeGreaterThanOrEqual(16000);
    });

  });

  describe("Gemini provider", () => {
    const gem: AiSettings = { ...settings, provider: "gemini", geminiKey: "AIza-test", geminiModel: "gemini-3.5-flash-lite" };
    const answer = (text: string, status = 200) => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }] }), { status });

    it("posts the transcript to generateContent with a JSON response schema and the user's key", async () => {
      const fetchMock = vi.fn(async () => answer(JSON.stringify({ clips: [clip(1, 4, 7, { title: "Best bit" })] })));
      vi.stubGlobal("fetch", fetchMock);
      const progress: string[] = [];
      const out = await findAiHighlights(cues, { settings: gem, ...opts, onProgress: (m) => progress.push(m) });
      expect(out[0]).toMatchObject({ start: 5, end: 25, title: "Best bit", score: 7 });
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
      expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("AIza-test");
      const body = JSON.parse(String(init.body));
      expect(body.systemInstruction.parts[0].text).toContain("clips");
      expect(body.contents[0].parts[0].text).toContain("[3] 15.0-20.0 Sentence 3.");
      expect(body.generationConfig.responseMimeType).toBe("application/json");
      expect(body.generationConfig.responseSchema.type).toBe("OBJECT");
      expect(body.generationConfig.responseSchema.properties.clips.items.properties.score.type).toBe("INTEGER");
      expect(body.generationConfig.responseSchema.required).toEqual(["clips"]);
      expect(progress[0]).toContain("gemini-3.5-flash-lite");
    });

    it("lists only the Gemini models that can read a transcript", async () => {
      const names = ["gemini-3.5-flash-lite", "gemini-3.1-flash-image", "gemini-2.5-flash-preview-tts", "gemini-3.5-transcribe", "gemini-3.1-pro-preview-customtools", "gemini-3-pro-image-preview", "gemini-3.5-flash", "gemma-3-27b"];
      vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ models: names.map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ["generateContent"] })) }), { status: 200 })));
      expect(await listGeminiModels("AIza-test")).toEqual(["gemini-3.5-flash", "gemini-3.5-flash-lite"]);
    });

    it("asks Gemini 3 models for low thinking and a roomy reply cap, and leaves older models alone", () => {
      const cfg = (model: string, plain = false) => geminiRequestBody("sys", "usr", model, plain).generationConfig as Record<string, unknown>;
      expect(cfg("gemini-3.8-flash")).toMatchObject({ maxOutputTokens: 32768, thinkingConfig: { thinkingLevel: "low" } });
      expect(cfg("gemini-3.5-flash-lite").thinkingConfig).toEqual({ thinkingLevel: "low" });
      expect(cfg("gemini-2.5-flash").thinkingConfig).toBeUndefined();
      expect(cfg("gemini-3.8-flash", true)).toMatchObject({ maxOutputTokens: 8192 });
      expect(cfg("gemini-3.8-flash", true).thinkingConfig).toBeUndefined();
    });

    it("keeps the clips that were finished when the reply is cut off at the token cap", () => {
      const cut = '{"clips":[{"startLine":1,"endLine":4,"title":"A \\"quoted\\" } bit","hook":"h","reason":"r","score":8},{"startLine":6,"endLine":9,"title":"B","hook":"h","reason":"r","score":7},{"startLine":14,"endLine":2';
      const kept = parseGeminiClips({ candidates: [{ content: { parts: [{ text: cut }] }, finishReason: "MAX_TOKENS" }] });
      expect(kept.map((c) => c.title)).toEqual(['A "quoted" } bit', "B"]);
      // Nothing finished: a plain explanation instead of "not valid JSON".
      expect(() => parseGeminiClips({ candidates: [{ content: { parts: [{ text: '{"clips":[{"startLine":1,"endLi' }] }, finishReason: "MAX_TOKENS" }] })).toThrow(/used up its reply space/);
      expect(salvageClips('{"clips":[]}')).toEqual([]);
      expect(salvageClips("not json at all")).toEqual([]);
    });

    it("asks again without the thinking setting when Google rejects it", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('{"error":{"code":400,"message":"Unknown name \\"thinkingConfig\\": Cannot find field."}}', { status: 400 }))
        .mockResolvedValueOnce(answer(JSON.stringify({ clips: [clip(1, 4, 7, { title: "Retry worked" })] })));
      vi.stubGlobal("fetch", fetchMock);
      const out = await findAiHighlights(cues, { settings: { ...gem, geminiModel: "gemini-3.8-flash" }, ...opts });
      expect(out[0]).toMatchObject({ title: "Retry worked" });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [first, second] = fetchMock.mock.calls.map((c) => JSON.parse(String((c[1] as RequestInit).body)).generationConfig);
      expect(first.thinkingConfig).toEqual({ thinkingLevel: "low" });
      expect(second.thinkingConfig).toBeUndefined();
      expect(second.maxOutputTokens).toBe(8192);
    });

    it("tries again when Gemini is busy, says so while it waits, and gives a plain message when it never recovers", async () => {
      const busy = () => new Response('{"error":{"code":503,"message":"This model is currently experiencing high demand."}}', { status: 503 });
      const fetchMock = vi.fn().mockResolvedValueOnce(busy()).mockResolvedValueOnce(busy()).mockResolvedValueOnce(answer(JSON.stringify({ clips: [clip(1, 4, 7, { title: "Third time" })] })));
      vi.stubGlobal("fetch", fetchMock);
      const progress: string[] = [];
      const out = await findAiHighlights(cues, { settings: gem, ...opts, retryDelaysMs: [1, 1, 1], onProgress: (m) => progress.push(m) });
      expect(out[0]).toMatchObject({ title: "Third time" });
      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(progress.filter((m) => /busy \(503\)/.test(m))).toHaveLength(2);
      expect(progress.some((m) => /\(2 of 3\)/.test(m))).toBe(true);

      const never = vi.fn(async () => busy());
      vi.stubGlobal("fetch", never);
      await expect(findAiHighlights(cues, { settings: gem, ...opts, retryDelaysMs: [1, 1, 1] })).rejects.toThrow(/overloaded right now \(503\).*3 tries/);
      expect(never).toHaveBeenCalledTimes(4);

      // A rejected key or a missing model is not retried.
      const nope = vi.fn(async () => new Response('{"error":{"code":404,"message":"x"}}', { status: 404 }));
      vi.stubGlobal("fetch", nope);
      await expect(findAiHighlights(cues, { settings: gem, ...opts, retryDelaysMs: [1, 1, 1] })).rejects.toThrow(/wasn't found/);
      expect(nope).toHaveBeenCalledTimes(1);
    });

    it("falls back to gemini-3.5-flash-lite when the chosen model stays overloaded, and says so", async () => {
      const busy = () => new Response('{"error":{"code":503,"message":"high demand"}}', { status: 503 });
      const big: AiSettings = { ...gem, geminiModel: "gemini-3.8-flash" };
      const fetchMock = vi.fn(async (url: string) => (String(url).includes("gemini-3.8-flash") ? busy() : answer(JSON.stringify({ clips: [clip(1, 4, 7, { title: "From lite" })] }))));
      vi.stubGlobal("fetch", fetchMock);
      const progress: string[] = [];
      const out = await findAiHighlights(cues, { settings: big, ...opts, retryDelaysMs: [1, 1, 1], onProgress: (m) => progress.push(m) });
      expect(out[0]).toMatchObject({ title: "From lite" });
      expect(fetchMock).toHaveBeenCalledTimes(5);
      expect((fetchMock.mock.calls[4] as unknown as [string])[0]).toContain("gemini-3.5-flash-lite:generateContent");
      expect(progress.some((m) => /switching to gemini-3\.5-flash-lite/.test(m))).toBe(true);
      expect(progress.at(-1)).toBe("gemini-3.5-flash-lite is choosing clips");

      // Both models busy: one plain message naming both.
      const never = vi.fn(async () => busy());
      vi.stubGlobal("fetch", never);
      await expect(findAiHighlights(cues, { settings: big, ...opts, retryDelaysMs: [1] })).rejects.toThrow(/overloaded right now \(503\).*gemini-3\.8-flash or gemini-3\.5-flash-lite/);
      expect(never).toHaveBeenCalledTimes(4);

      // A model that isn't busy but fails otherwise does not fall back.
      const gone = vi.fn(async () => new Response('{"error":{"code":404,"message":"x"}}', { status: 404 }));
      vi.stubGlobal("fetch", gone);
      await expect(findAiHighlights(cues, { settings: big, ...opts, retryDelaysMs: [1] })).rejects.toThrow(/"gemini-3\.8-flash" wasn't found/);
      expect(gone).toHaveBeenCalledTimes(1);
    });

    it("stops waiting between retries when the user cancels", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
      const ctl = new AbortController();
      const run = findAiHighlights(cues, { settings: gem, ...opts, retryDelaysMs: [60000], signal: ctl.signal });
      setTimeout(() => ctl.abort(), 20);
      await expect(run).rejects.toMatchObject({ name: "AbortError" });
    });

    it("converts the schema, reads blocked or truncated answers, and explains errors", async () => {
      expect(toGeminiSchema({ type: "object", additionalProperties: false, properties: { a: { type: "array", items: { type: "string" } } } })).toEqual({ type: "OBJECT", properties: { a: { type: "ARRAY", items: { type: "STRING" } } } });
      expect(() => parseGeminiClips({ promptFeedback: { blockReason: "SAFETY" } })).toThrow(/declined/);
      expect(() => parseGeminiClips({ candidates: [{ finishReason: "MAX_TOKENS" }] })).toThrow(/stopped early/);
      expect(parseGeminiClips({ candidates: [{ content: { parts: [{ text: '{"clips":' }, { text: "[]}" }] } }] })).toEqual([]);
      vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}', { status: 400 })));
      await expect(findAiHighlights(cues, { settings: gem, ...opts })).rejects.toThrow(/rejected the API key/);
      vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"code":404,"message":"models/nope is not found"}}', { status: 404 })));
      await expect(findAiHighlights(cues, { settings: { ...gem, geminiModel: "nope" }, ...opts })).rejects.toThrow(/"nope" wasn't found/);
      vi.stubGlobal("fetch", vi.fn(async () => new Response('{"error":{"code":429,"message":"quota"}}', { status: 429 })));
      await expect(findAiHighlights(cues, { settings: gem, ...opts })).rejects.toThrow(/429/);
      vi.stubGlobal("fetch", vi.fn());
      await expect(findAiHighlights(cues, { settings: { ...gem, geminiKey: "" }, ...opts })).rejects.toThrow(/Google AI Studio API key/);
      expect(geminiRequestBody("sys", "usr").generationConfig).toMatchObject({ responseMimeType: "application/json" });
    });

  });

  describe("DeepSeek provider", () => {
    const ds: AiSettings = { ...settings, provider: "deepseek", deepseekKey: "sk-ds-test", deepseekModel: "deepseek-flash" };
    const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

    it("posts to api.deepseek.com and drops to json_object when DeepSeek has no json_schema mode", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('{"error":{"message":"This response_format type is unavailable now"}}', { status: 400 }))
        .mockResolvedValueOnce(answer(JSON.stringify({ clips: [clip(1, 4, 6, { title: "Best bit" })] })));
      vi.stubGlobal("fetch", fetchMock);
      const progress: string[] = [];
      const out = await findAiHighlights(cues, { settings: ds, ...opts, onProgress: (m) => progress.push(m) });
      expect(out[0]).toMatchObject({ start: 5, end: 25, title: "Best bit", score: 6 });
      const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
      expect(url).toBe("https://api.deepseek.com/chat/completions");
      expect((init.headers as Record<string, string>).Authorization).toBe("Bearer sk-ds-test");
      const body = JSON.parse(String(init.body));
      expect(body.model).toBe("deepseek-flash");
      expect(body.response_format.type).toBe("json_object");
      expect(progress[0]).toContain("deepseek-flash at api.deepseek.com");
    });

    it("names DeepSeek in errors and ignores the OpenAI-compatible key", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
      await expect(findAiHighlights(cues, { settings: ds, ...opts })).rejects.toThrow(/DeepSeek rejected the API key \(401\)/);
      vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
      await expect(findAiHighlights(cues, { settings: ds, ...opts })).rejects.toThrow(/DeepSeek is rate-limiting/);
      vi.stubGlobal("fetch", vi.fn());
      await expect(findAiHighlights(cues, { settings: { ...ds, deepseekKey: "", apiKey: "sk-other" }, ...opts })).rejects.toThrow(/Add your DeepSeek API key/);
    });
  });

  describe("xAI provider", () => {
    const grok: AiSettings = { ...settings, provider: "xai", xaiKey: "xai-test", xaiModel: "grok-4" };
    const answer = (content: string) => new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

    it("posts the transcript to api.x.ai as an OpenAI-style chat completion with the user's key", async () => {
      const fetchMock = vi.fn(async () => answer(JSON.stringify({ clips: [clip(1, 4, 6, { title: "Best bit" })] })));
      vi.stubGlobal("fetch", fetchMock);
      const progress: string[] = [];
      const out = await findAiHighlights(cues, { settings: grok, ...opts, onProgress: (m) => progress.push(m) });
      expect(out[0]).toMatchObject({ start: 5, end: 25, title: "Best bit", score: 6 });
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe("https://api.x.ai/v1/chat/completions");
      expect((init.headers as Record<string, string>).Authorization).toBe("Bearer xai-test");
      const body = JSON.parse(String(init.body));
      expect(body.model).toBe("grok-4");
      expect(body.response_format.type).toBe("json_schema");
      expect(progress[0]).toContain("grok-4 at api.x.ai");
    });

    it("names xAI in errors and ignores the OpenAI-compatible key", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
      await expect(findAiHighlights(cues, { settings: grok, ...opts })).rejects.toThrow(/xAI rejected the API key \(401\)/);
      vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
      await expect(findAiHighlights(cues, { settings: grok, ...opts })).rejects.toThrow(/xAI is rate-limiting/);
      vi.stubGlobal("fetch", vi.fn());
      await expect(findAiHighlights(cues, { settings: { ...grok, xaiKey: "", apiKey: "sk-other" }, ...opts })).rejects.toThrow(/Add your xAI API key/);
    });

    it("never touches the cloud when Ollama is the provider", async () => {
      const fetchMock = vi.fn(async () => ollamaStream(JSON.stringify({ clips: [clip(1, 4, 8)] })));
      vi.stubGlobal("fetch", fetchMock);
      await findAiHighlights(cues, { settings: { ...grok, provider: "ollama", apiKey: "sk-test", anthropicKey: "sk-ant-test", geminiKey: "AIza-test" }, ...opts });
      expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toBe("http://localhost:11434/api/chat");
    });
  });
});

describe("AI settings", () => {
  const store = new Map<string, string>();
  const localStorageMock = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
  });

  it("defaults to Ollama on this computer with the local model", () => {
    vi.stubGlobal("localStorage", localStorageMock);
    expect(loadAiSettings()).toEqual(DEFAULT_AI_SETTINGS);
    expect(DEFAULT_AI_SETTINGS.provider).toBe("ollama");
    expect(isCloudProvider("ollama")).toBe(false);
    expect(isCloudProvider("anthropic")).toBe(true);
    expect(activeModel(DEFAULT_AI_SETTINGS)).toBe("qwen3.8:27b");
  });

  it("keeps settings saved before the provider option existed on the local model", () => {
    vi.stubGlobal("localStorage", localStorageMock);
    store.set("reelflow.ai", JSON.stringify({ endpoint: "http://localhost:11434", model: "qwen3.8:27b" }));
    const s = loadAiSettings();
    expect(s.provider).toBe("ollama");
    expect(activeModel(s)).toBe("qwen3.8:27b");
    expect(s.apiKey).toBe("");
  });

  it("only uses the cloud model when the provider was switched on purpose", () => {
    vi.stubGlobal("localStorage", localStorageMock);
    store.set("reelflow.ai", JSON.stringify({ provider: "openai", apiBase: "https://api.openai.com/v1/", apiKey: " sk-x ", apiModel: "gpt-4o-mini" }));
    const s = loadAiSettings();
    expect(s).toMatchObject({ provider: "openai", apiBase: "https://api.openai.com/v1", apiKey: "sk-x", model: "qwen3.8:27b" });
    expect(activeModel(s)).toBe("gpt-4o-mini");
    store.set("reelflow.ai", JSON.stringify({ provider: "anthropic", anthropicKey: "sk-ant-x" }));
    const a = loadAiSettings();
    expect(a).toMatchObject({ provider: "anthropic", anthropicKey: "sk-ant-x", anthropicModel: "claude-sonnet-5-5", model: "qwen3.8:27b" });
    expect(activeModel(a)).toBe("claude-sonnet-5-5");
    store.set("reelflow.ai", JSON.stringify({ provider: "gemini", geminiKey: "AIza-x" }));
    const g = loadAiSettings();
    expect(g).toMatchObject({ provider: "gemini", geminiKey: "AIza-x", geminiModel: "gemini-3.5-flash-lite", model: "qwen3.8:27b" });
    expect(activeModel(g)).toBe("gemini-3.5-flash-lite");
    store.set("reelflow.ai", JSON.stringify({ provider: "xai", xaiKey: "xai-x" }));
    const x = loadAiSettings();
    expect(x).toMatchObject({ provider: "xai", xaiKey: "xai-x", xaiModel: "grok-4", model: "qwen3.8:27b" });
    expect(activeModel(x)).toBe("grok-4");
    store.set("reelflow.ai", JSON.stringify({ provider: "deepseek", deepseekKey: "sk-ds-x" }));
    const d = loadAiSettings();
    expect(d).toMatchObject({ provider: "deepseek", deepseekKey: "sk-ds-x", deepseekModel: "deepseek-flash", model: "qwen3.8:27b" });
    expect(activeModel(d)).toBe("deepseek-flash");
  });

  it("parses plain, fenced and broken answers", () => {
    expect(parseClips('{"clips":[]}')).toEqual([]);
    expect(parseClips('Sure!\n```json\n{"clips":[{"startLine":1,"endLine":2,"score":5}]}\n```')).toHaveLength(1);
    expect(() => parseClips("no json here")).toThrow(/valid JSON/);
    expect(openAiRequestBody("m", "sys", "usr", "json_schema").response_format).toMatchObject({ type: "json_schema" });
  });
});
