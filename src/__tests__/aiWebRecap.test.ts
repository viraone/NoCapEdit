import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { webRecapAi } from "@/lib/ai/webRecap"
import { saveKey, removeKey } from "@/lib/ai/userKey"
import type { Fetcher } from "@/lib/ai/keyCalls"

const KEY = "test-key-0123456789"

function stubStorage(): Map<string, string> {
  const store = new Map<string, string>()
  const fakeStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v) },
    removeItem: (k: string) => { store.delete(k) },
  }
  vi.stubGlobal("window", { localStorage: fakeStorage, addEventListener() {}, removeEventListener() {} })
  return store
}

function makeFetcher(body: unknown): { fetcher: Fetcher; urls: string[] } {
  const urls: string[] = []
  const fetcher: Fetcher = (u) => {
    urls.push(u)
    return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
  }
  return { fetcher, urls }
}

function geminiReply(text: string) {
  return {
    candidates: [
      {
        content: {
          parts: [
            { text }
          ]
        }
      }
    ]
  }
}

describe("webRecapAi", () => {
  beforeEach(() => {
    stubStorage()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("no saved key: titles rejects with 'Add your AI key first.' and fetcher is never called", async () => {
    const { fetcher, urls } = makeFetcher(geminiReply("{\"titles\":[\"T1\",\"T2\"]}"))
    const ai = webRecapAi({ fetcher })
    await expect(ai.titles(["a story about my cat", "airport security"])).rejects.toThrow("Add your AI key first.")
    expect(urls.length).toBe(0)
  })

  it("with saved Gemini key: titles calls correct address, key not in address, resolves to titles", async () => {
    saveKey({ company: "gemini", key: KEY, model: "gemini-pro" })
    const replyText = "{\"titles\":[\"Cat Story\",\"Security Check\"]}"
    const { fetcher, urls } = makeFetcher(geminiReply(replyText))
    const ai = webRecapAi({ fetcher })
    const result = await ai.titles(["a story about my cat", "airport security"])
    
    expect(urls.length).toBe(1)
    expect(urls[0]).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\//)
    expect(urls[0]).not.toContain(KEY)
    
    expect(result.titles).toEqual(["Cat Story", "Security Check"])
    expect(result.by).toBe("Google Gemini")
  })

  it("hook resolves with lines, zero-based open index, why, and by 'Google Gemini'", async () => {
    saveKey({ company: "gemini", key: KEY, model: "gemini-pro" })
    const replyText = "{\"lines\":[\"Line 1\",\"Line 2\",\"Line 3\"],\"open\":2,\"why\":\"It was funny\"}"
    const { fetcher } = makeFetcher(geminiReply(replyText))
    const ai = webRecapAi({ fetcher })
    const moments = [
      { text: "Moment 1", seconds: 10 },
      { text: "Moment 2", seconds: 20 }
    ]
    const result = await ai.hook(moments)
    
    expect(result.lines).toEqual(["Line 1", "Line 2", "Line 3"])
    expect(result.open).toBe(1) // 2 in reply -> 1 zero-based
    expect(result.why).toBe("It was funny")
    expect(result.by).toBe("Google Gemini")
  })

  it("after removeKey, next call rejects and fetcher is not called again", async () => {
    saveKey({ company: "gemini", key: KEY, model: "gemini-pro" })
    const replyText = "{\"titles\":[\"T1\",\"T2\"]}"
    const { fetcher, urls } = makeFetcher(geminiReply(replyText))
    const ai = webRecapAi({ fetcher })
    
    // First call succeeds
    await ai.titles(["a story about my cat", "airport security"])
    expect(urls.length).toBe(1)
    
    removeKey()
    
    // Second call fails
    await expect(ai.titles(["a story about my cat", "airport security"])).rejects.toThrow("Add your AI key first.")
    expect(urls.length).toBe(1) // Still 1, not called again
  })

  it("reply that is not JSON rejects with \"Google Gemini's answer could not be used.\"", async () => {
    saveKey({ company: "gemini", key: KEY, model: "gemini-pro" })
    const { fetcher } = makeFetcher(geminiReply("This is not JSON"))
    const ai = webRecapAi({ fetcher })
    
    await expect(ai.titles(["a story about my cat", "airport security"])).rejects.toThrow("Google Gemini's answer could not be used.")
  })
})
