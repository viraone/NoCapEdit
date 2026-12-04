import { describe, it, expect, vi, afterEach } from "vitest"
import { chatRequest } from "@/lib/ai/keyProviders"
import { chatText, chatCutOff, modelNames, pickModel } from "@/lib/ai/keyReplies"
import { sendWire, askCompany, testKey, type Fetcher } from "@/lib/ai/keyCalls"
import { loadKey, saveKey, removeKey, allowPictures, subscribeKey } from "@/lib/ai/userKey"

const KEY = "test-key-0123456789"
const IMG = "data:image/jpeg;base64,AAAA"
const ask = { messages: [{ role: "user" as const, content: "hi" }], temperature: 0, maxTokens: 16 }
const imgAsk = { messages: [{ role: "user" as const, content: [{ type: "text" as const, text: "hi" }, { type: "image_url" as const, image_url: { url: IMG } }] }], temperature: 0, maxTokens: 16 }

function host(url: string): string { return new URL(url).host }

describe("chatRequest", () => {
  it("openai", () => {
    const r = chatRequest("openai", KEY, "gpt-4o", ask)
    expect(host(r.url)).toBe("api.openai.com")
    expect(r.headers.authorization).toContain(KEY)
    expect(r.url).not.toContain(KEY)
    expect(r.body).not.toContain(KEY)
  })
  it("anthropic", () => {
    const r = chatRequest("anthropic", KEY, "claude-3", ask)
    expect(host(r.url)).toBe("api.anthropic.com")
    expect(r.headers["x-api-key"]).toBe(KEY)
    expect(r.url).not.toContain(KEY)
    expect(r.body).not.toContain(KEY)
  })
  it("gemini", () => {
    const r = chatRequest("gemini", KEY, "gemini-pro", ask)
    expect(host(r.url)).toBe("generativelanguage.googleapis.com")
    expect(r.headers["x-goog-api-key"]).toBe(KEY)
    expect(r.url).not.toContain(KEY)
    expect(r.body).not.toContain(KEY)
  })
  it("openrouter", () => {
    const r = chatRequest("openrouter", KEY, "llama", ask)
    expect(host(r.url)).toBe("openrouter.ai")
    expect(r.headers.authorization).toContain(KEY)
    expect(r.url).not.toContain(KEY)
    expect(r.body).not.toContain(KEY)
  })
  it("deepseek", () => {
    const r = chatRequest("deepseek", KEY, "deepseek-chat", ask)
    expect(host(r.url)).toBe("api.deepseek.com")
    expect(r.headers.authorization).toContain(KEY)
    expect(r.url).not.toContain(KEY)
    expect(r.body).not.toContain(KEY)
    const body = JSON.parse(r.body!)
    expect(body.model).toBe("deepseek-flash")
    expect(body.thinking).toEqual({ type: "disabled" })
  })
  it("anthropic image -> base64 AAAA", () => {
    const r = chatRequest("anthropic", KEY, "claude-3", imgAsk)
    expect(r.body).toContain('"data":"AAAA"')
  })
  it("gemini image -> base64 AAAA", () => {
    const r = chatRequest("gemini", KEY, "gemini-pro", imgAsk)
    expect(r.body).toContain('"data":"AAAA"')
  })
  it("deepseek throws on picture", () => {
    expect(() => chatRequest("deepseek", KEY, "deepseek-chat", imgAsk)).toThrow()
  })
  it("bad key throws", () => {
    expect(() => chatRequest("openai", "short", "gpt-4o", ask)).toThrow()
  })
  it("model with .. throws", () => {
    expect(() => chatRequest("openai", KEY, "gpt..4o", ask)).toThrow()
  })
  it("gemini refuses model with /", () => {
    expect(() => chatRequest("gemini", KEY, "models/gemini-pro", ask)).toThrow()
  })
})

describe("chatText", () => {
  it("openai", () => { expect(chatText("openai", { choices: [{ message: { content: "hello" } }] })).toBe("hello") })
  it("anthropic", () => { expect(chatText("anthropic", { content: [{ type: "text", text: "hi" }] })).toBe("hi") })
  it("gemini", () => { expect(chatText("gemini", { candidates: [{ content: { parts: [{ text: "yo" }] } }] })).toBe("yo") })
  it("openrouter", () => { expect(chatText("openrouter", { choices: [{ message: { content: "or" } }] })).toBe("or") })
  it("deepseek", () => { expect(chatText("deepseek", { choices: [{ message: { content: "ds" } }] })).toBe("ds") })
  it("null for null", () => { expect(chatText("openai", null)).toBeNull() })
  it("null for {}", () => { expect(chatText("openai", {})).toBeNull() })
  it("null for string", () => { expect(chatText("openai", "x")).toBeNull() })
})

describe("chatCutOff", () => {
  it("openai", () => { expect(chatCutOff("openai", { choices: [{ finish_reason: "length" }] })).toBe(true) })
  it("anthropic", () => { expect(chatCutOff("anthropic", { stop_reason: "max_tokens" })).toBe(true) })
  it("gemini", () => { expect(chatCutOff("gemini", { candidates: [{ finishReason: "MAX_TOKENS" }] })).toBe(true) })
  it("openrouter", () => { expect(chatCutOff("openrouter", { choices: [{ finish_reason: "length" }] })).toBe(true) })
  it("deepseek", () => { expect(chatCutOff("deepseek", { choices: [{ finish_reason: "length" }] })).toBe(true) })
})

describe("modelNames", () => {
  it("openai filters", () => {
    const d = { data: [{ id: "gpt-9-mini" }, { id: "gpt-9-audio-preview" }, { id: "whisper-1" }] }
    expect(modelNames("openai", d)).toEqual(["gpt-9-mini"])
  })
  it("gemini filters", () => {
    const d = { models: [{ name: "models/gemini-9-flash", supportedGenerationMethods: ["generateContent"] }, { name: "models/gemini-embedding", supportedGenerationMethods: ["embedContent"] }] }
    expect(modelNames("gemini", d)).toEqual(["gemini-9-flash"])
  })
  it("anthropic", () => {
    expect(modelNames("anthropic", { data: [{ id: "claude-x" }] })).toEqual(["claude-x"])
  })
  it("pickModel openai", () => {
    expect(pickModel("openai", ["gpt-8-mini", "gpt-10-mini"])).toBe("gpt-10-mini")
  })
})

describe("keyCalls", () => {
  afterEach(() => { vi.restoreAllMocks() })
  it("sendWire uses redirect error and credentials omit", async () => {
    let captured: RequestInit | undefined
    const f: Fetcher = (_u, i) => { captured = i; return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })) }
    await sendWire("openai", KEY, { url: "https://api.openai.com/v1/chat/completions", method: "POST", headers: {}, body: "{}" }, 5000, f)
    expect(captured?.redirect).toBe("error")
    expect(captured?.credentials).toBe("omit")
  })
  it("401 scrubs key", async () => {
    const f: Fetcher = () => Promise.resolve(new Response(JSON.stringify({ error: { message: `bad key ${KEY} here` } }), { status: 401 }))
    await expect(sendWire("openai", KEY, { url: "https://x.com", method: "GET", headers: {} }, 5000, f)).rejects.toThrow(/did not accept the key/)
    await expect(sendWire("openai", KEY, { url: "https://x.com", method: "GET", headers: {} }, 5000, f)).rejects.not.toThrow(KEY)
  })
  it("fetcher throw scrubs key", async () => {
    const f: Fetcher = () => Promise.reject(new Error(`boom ${KEY}`))
    await expect(sendWire("openai", KEY, { url: "https://x.com", method: "GET", headers: {} }, 5000, f)).rejects.toThrow(/could not be reached/)
    await expect(sendWire("openai", KEY, { url: "https://x.com", method: "GET", headers: {} }, 5000, f)).rejects.not.toThrow(KEY)
  })
  it("askCompany returns text", async () => {
    const f: Fetcher = () => Promise.resolve(new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200 }))
    expect(await askCompany({ company: "openai", key: KEY, model: "gpt-4o" }, ask, 5000, f)).toBe("ok")
  })
  it("testKey 429", async () => {
    const f: Fetcher = () => Promise.resolve(new Response(JSON.stringify({ error: { message: "rate" } }), { status: 429 }))
    const r = await testKey({ company: "openai", key: KEY, model: "gpt-4o" }, f)
    expect(r.ok).toBe(false)
  })
})

describe("userKey", () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it("no window: loadKey null, saveKey false", () => {
    expect(loadKey()).toBeNull()
    expect(saveKey({ company: "openai", key: KEY, model: "gpt-4o" })).toBe(false)
  })
  it("with window stub", () => {
    const store = new Map<string, string>()
    const fakeStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } }
    vi.stubGlobal("window", { localStorage: fakeStorage, addEventListener() {}, removeEventListener() {} })
    expect(saveKey({ company: "openai", key: KEY, model: "gpt-4o" })).toBe(true)
    const saved = loadKey()
    expect(saved?.key).toBe(KEY)
    expect(saved?.pictures).toBe(false)
    expect(allowPictures("openai")).toBe(true)
    expect(loadKey()?.pictures).toBe(true)
    saveKey({ company: "openai", key: KEY, model: "gpt-4o-mini" })
    expect(loadKey()?.pictures).toBe(true)
    saveKey({ company: "anthropic", key: KEY, model: "claude-3" })
    expect(loadKey()?.pictures).toBe(false)
    saveKey({ company: "deepseek", key: KEY, model: "deepseek-chat", pictures: true })
    expect(loadKey()?.pictures).toBe(false)
    removeKey()
    expect(loadKey()).toBeNull()
    store.set("nocap.aiKey.v1", "garbage{{{")
    expect(loadKey()).toBeNull()
    let called = 0
    const unsub = subscribeKey(() => { called++ })
    saveKey({ company: "openai", key: KEY, model: "gpt-4o" })
    expect(called).toBe(1)
    unsub()
    saveKey({ company: "openai", key: KEY, model: "gpt-4o" })
    expect(called).toBe(1)
  })
})
