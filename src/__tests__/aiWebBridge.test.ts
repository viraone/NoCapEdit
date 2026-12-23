import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { webBridge, NO_KEY, WORDS_ONLY_MODEL } from "@/lib/ai/webBridge"
import { loadKey, saveKey, removeKey } from "@/lib/ai/userKey"
import type { Fetcher } from "@/lib/ai/keyCalls"

const KEY = "test-key-0123456789"
const IMG = "data:image/jpeg;base64,AAAA"
const coachAsk = { facts: "A video", measures: "", frames: [{ time: 0, jpeg: IMG }] }
const coverAsk = { facts: "A video", frames: [{ time: 0, jpeg: IMG }] }
const insightsAsk = { jpegs: [IMG] }
const postAsk = { facts: "A video" }
const chatAsk = { facts: "A video", turns: [{ role: "you" as const, text: "hi" }] }
const coachAnswer = { choices: [{ message: { content: "{\"why\":\"ok\",\"fixes\":[\"a\"],\"banners\":[],\"faces\":[],\"sees\":\"\"}" } }] }

function stubStorage(): Map<string, string> {
  const store = new Map<string, string>()
  const fakeStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
    removeItem: (k: string) => { store.delete(k) },
  }
  vi.stubGlobal("window", { localStorage: fakeStorage, addEventListener() {}, removeEventListener() {} })
  vi.stubGlobal("localStorage", fakeStorage)
  return store
}

function makeFetcher(body: unknown): { fetcher: Fetcher; calls: string[] } {
  const calls: string[] = []
  const fetcher: Fetcher = (_u, i) => {
    calls.push(typeof i.body === "string" ? i.body : "")
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
  }
  return { fetcher, calls }
}

describe("webBridge", () => {
  beforeEach(() => { stubStorage() })
  afterEach(() => { vi.unstubAllGlobals() })

  it("no saved key: chat rejects NO_KEY, others ok:false, fetcher never called", async () => {
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    await expect(b.chat(chatAsk)).rejects.toThrow(NO_KEY)
    expect((await b.coach(coachAsk)).ok).toBe(false)
    expect((await b.coverPick(coverAsk)).ok).toBe(false)
    expect((await b.insights(insightsAsk)).ok).toBe(false)
    expect((await b.postPackage(postAsk)).ok).toBe(false)
    expect(calls.length).toBe(0)
  })

  it("openai saved, pictures not allowed, askPictures false: ok:false, fetcher never called, pictures stays false", async () => {
    saveKey({ company: "openai", key: KEY, model: "gpt-4o" })
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => false)
    const b = webBridge({ askPictures, fetcher })
    expect((await b.coach(coachAsk)).ok).toBe(false)
    expect((await b.coverPick(coverAsk)).ok).toBe(false)
    expect((await b.insights(insightsAsk)).ok).toBe(false)
    expect(calls.length).toBe(0)
    expect(loadKey()?.pictures).toBe(false)
  })

  it("askPictures true: coach sends one request with AAAA, pictures becomes true, insights does not ask again", async () => {
    saveKey({ company: "openai", key: KEY, model: "gpt-4o" })
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    const r = await b.coach(coachAsk)
    expect(r.ok).toBe(true)
    expect(calls.length).toBe(1)
    expect(calls[0]).toContain("AAAA")
    expect(loadKey()?.pictures).toBe(true)
    await b.insights(insightsAsk)
    expect(askPictures).toHaveBeenCalledTimes(1)
  })

  it("key replaced during askPictures: ok:false, fetcher never called", async () => {
    saveKey({ company: "openai", key: KEY, model: "gpt-4o" })
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => {
      saveKey({ company: "anthropic", key: KEY, model: "claude-3" })
      return true
    })
    const b = webBridge({ askPictures, fetcher })
    expect((await b.coach(coachAsk)).ok).toBe(false)
    expect(calls.length).toBe(0)
  })

  it("key removed during askPictures: ok:false, fetcher never called", async () => {
    saveKey({ company: "openai", key: KEY, model: "gpt-4o" })
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => {
      removeKey()
      return true
    })
    const b = webBridge({ askPictures, fetcher })
    expect((await b.coach(coachAsk)).ok).toBe(false)
    expect(calls.length).toBe(0)
  })

  it("deepseek saved: coach ok:false mentioning reads words only, askPictures not called, fetcher not called", async () => {
    saveKey({ company: "deepseek", key: KEY, model: "deepseek-chat" })
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    const r = await b.coach(coachAsk)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.why).toContain("reads words only")
    expect(askPictures).not.toHaveBeenCalled()
    expect(calls.length).toBe(0)
  })

  it("postPackage never calls askPictures and body has no image_url", async () => {
    saveKey({ company: "openai", key: KEY, model: "gpt-4o" })
    const { fetcher, calls } = makeFetcher({ choices: [{ message: { content: "post text" } }] })
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    await b.postPackage(postAsk)
    expect(askPictures).not.toHaveBeenCalled()
    expect(calls.length).toBe(1)
    expect(calls[0]).not.toContain("image_url")
  })

  it("chat: body mentions website version; schedule block stripped; by OpenAI (your key)", async () => {
    saveKey({ company: "openai", key: KEY, model: "gpt-4o" })
    const answer = "Sure.\n```schedule\n{\"at\":\"x\"}\n```\nMore text."
    const { fetcher, calls } = makeFetcher({ choices: [{ message: { content: answer } }] })
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    const r = await b.chat(chatAsk)
    expect(calls[0]).toContain("website version")
    expect(r.reply).toContain("Sure.")
    expect(r.reply).toContain("More text.")
    expect(r.reply).not.toContain("schedule")
    expect(r.by).toBe("OpenAI (your key)")
  })

  it("chat: only schedule block rejects with Scheduling needs", async () => {
    saveKey({ company: "openai", key: KEY, model: "gpt-4o" })
    const answer = "```schedule\n{\"at\":\"x\"}\n```"
    const { fetcher } = makeFetcher({ choices: [{ message: { content: answer } }] })
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    await expect(b.chat(chatAsk)).rejects.toThrow("Scheduling needs")
  })

  it("openrouter words-only model, no picture model: refused, no request", async () => {
    saveKey({ company: "openrouter", key: KEY, model: "a/words", pictures: true })
    localStorage.setItem("nocap.aiModelFacts.v1", JSON.stringify({ "a/words": false }))
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    const r = await b.coach(coachAsk)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.why).toBe(WORDS_ONLY_MODEL)
    expect(calls.length).toBe(0)
  })

  it("openrouter words-only model with picture model saved: request uses picture model", async () => {
    saveKey({ company: "openrouter", key: KEY, model: "a/words", pictures: true })
    localStorage.setItem("nocap.aiModelFacts.v1", JSON.stringify({ "a/words": false, "b/vision": true }))
    localStorage.setItem("nocap.aiPictureModel.v1", "b/vision")
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    const r = await b.coach(coachAsk)
    expect(r.ok).toBe(true)
    expect(calls.length).toBe(1)
    expect(JSON.parse(calls[0]).model).toBe("b/vision")
  })

  it("openrouter unknown model: proceeds with saved model", async () => {
    saveKey({ company: "openrouter", key: KEY, model: "c/unknown", pictures: true })
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    const r = await b.coach(coachAsk)
    expect(r.ok).toBe(true)
    expect(calls.length).toBe(1)
    expect(JSON.parse(calls[0]).model).toBe("c/unknown")
  })

  it("openrouter picture model known blind: refused with WORDS_ONLY_MODEL", async () => {
    saveKey({ company: "openrouter", key: KEY, model: "c/unknown", pictures: true })
    localStorage.setItem("nocap.aiModelFacts.v1", JSON.stringify({ "d/blind": false }))
    localStorage.setItem("nocap.aiPictureModel.v1", "d/blind")
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    const r = await b.coach(coachAsk)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.why).toBe(WORDS_ONLY_MODEL)
    expect(calls.length).toBe(0)
  })

  it("openai company: picture model and facts ignored", async () => {
    saveKey({ company: "openai", key: KEY, model: "gpt-4o", pictures: true })
    localStorage.setItem("nocap.aiModelFacts.v1", JSON.stringify({ "gpt-4o": false }))
    localStorage.setItem("nocap.aiPictureModel.v1", "b/vision")
    const { fetcher, calls } = makeFetcher(coachAnswer)
    const askPictures = vi.fn(async () => true)
    const b = webBridge({ askPictures, fetcher })
    const r = await b.coach(coachAsk)
    expect(r.ok).toBe(true)
    expect(calls.length).toBe(1)
    expect(JSON.parse(calls[0]).model).toBe("gpt-4o")
  })
})
