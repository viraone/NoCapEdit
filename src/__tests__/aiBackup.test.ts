import { beforeEach, describe, expect, it } from "vitest"
import { askCompany, testKey, type Fetcher } from "@/lib/ai/keyCalls"
import { clearProblems, readProblems } from "@/lib/errors/problemLog"

const KEY = "gem-" + "k".repeat(20)
const ASK = { messages: [{ role: "user" as const, content: "hi" }], temperature: 0, maxTokens: 16 }
const PAUSE = { pause: async () => {} }
const GEM = { company: "gemini" as const, key: KEY, model: "gemini-2.0-flash" }
const OAI = { company: "openai" as const, key: KEY, model: "gpt-4o" }

const MODEL_LIST = { models: [{ name: "models/gemini-3.1-flash-lite", supportedGenerationMethods: ["generateContent"] }] }
const CHAT_OK = { candidates: [{ content: { parts: [{ text: "ok" }] } }] }

function makeFetcher(responses: Array<{ status: number; body?: unknown }>): { fetcher: Fetcher; urls: string[] } {
  const urls: string[] = []
  let i = 0
  const fetcher: Fetcher = (url) => {
    urls.push(url)
    const r = responses[i] ?? responses[responses.length - 1]
    i++
    return Promise.resolve(new Response(JSON.stringify(r.body ?? {}), { status: r.status }))
  }
  return { fetcher, urls }
}

beforeEach(() => { clearProblems() })

describe("gemini retry and lighter model", () => {
  it("503 then success on same model (2 requests)", async () => {
    const { fetcher, urls } = makeFetcher([
      { status: 503 },
      { status: 200, body: CHAT_OK },
    ])
    const text = await askCompany(GEM, ASK, 5000, fetcher, PAUSE)
    expect(text).toBe("ok")
    expect(urls.length).toBe(2)
    expect(urls[0]).toContain(":generateContent")
    expect(urls[1]).toContain(":generateContent")
  })

  it("503, 503, then lighter model answers (4 requests)", async () => {
    const { fetcher, urls } = makeFetcher([
      { status: 503 },
      { status: 503 },
      { status: 200, body: MODEL_LIST },
      { status: 200, body: CHAT_OK },
    ])
    const text = await askCompany(GEM, ASK, 5000, fetcher, PAUSE)
    expect(text).toBe("ok")
    expect(urls.length).toBe(4)
    expect(urls[3]).toContain("gemini-3.1-flash-lite")
  })

  it("429 goes straight to lighter model (3 requests)", async () => {
    const { fetcher, urls } = makeFetcher([
      { status: 429 },
      { status: 200, body: MODEL_LIST },
      { status: 200, body: CHAT_OK },
    ])
    const text = await askCompany(GEM, ASK, 5000, fetcher, PAUSE)
    expect(text).toBe("ok")
    expect(urls.length).toBe(3)
    expect(urls[2]).toContain("gemini-3.1-flash-lite")
  })

  it("timeout goes to lighter model", async () => {
    let call = 0
    const urls: string[] = []
    const fetcher: Fetcher = (url) => {
      urls.push(url)
      call++
      if (call === 1) {
        const e = new Error("timeout")
        e.name = "TimeoutError"
        return Promise.reject(e)
      }
      if (call === 2) return Promise.resolve(new Response(JSON.stringify(MODEL_LIST), { status: 200 }))
      return Promise.resolve(new Response(JSON.stringify(CHAT_OK), { status: 200 }))
    }
    const text = await askCompany(GEM, ASK, 5000, fetcher, PAUSE)
    expect(text).toBe("ok")
    expect(urls.length).toBe(3)
    expect(urls[2]).toContain("gemini-3.1-flash-lite")
  })

  it("empty model list gives the first error (503)", async () => {
    const { fetcher } = makeFetcher([
      { status: 503 },
      { status: 503 },
      { status: 200, body: { models: [] } },
    ])
    await expect(askCompany(GEM, ASK, 5000, fetcher, PAUSE)).rejects.toThrow(/503/)
  })

  it("lighter model failing gives message containing 'The app also tried gemini-3.1-flash-lite'", async () => {
    const { fetcher } = makeFetcher([
      { status: 503 },
      { status: 503 },
      { status: 200, body: MODEL_LIST },
      { status: 503 },
    ])
    await expect(askCompany(GEM, ASK, 5000, fetcher, PAUSE)).rejects.toThrow(/The app also tried gemini-3\.1-flash-lite/)
  })

  it("400 makes exactly one request", async () => {
    const { fetcher, urls } = makeFetcher([{ status: 400 }])
    await expect(askCompany(GEM, ASK, 5000, fetcher, PAUSE)).rejects.toThrow()
    expect(urls.length).toBe(1)
  })

  it("openai with 503 makes exactly one request", async () => {
    const { fetcher, urls } = makeFetcher([{ status: 503 }])
    await expect(askCompany(OAI, ASK, 5000, fetcher, PAUSE)).rejects.toThrow()
    expect(urls.length).toBe(1)
  })

  it("testKey with 503 on gemini makes exactly one request", async () => {
    const { fetcher, urls } = makeFetcher([{ status: 503 }])
    const r = await testKey(GEM, fetcher)
    expect(r.ok).toBe(false)
    expect(urls.length).toBe(1)
  })

  it("recorded problem has correct details and key is not leaked", async () => {
    const { fetcher } = makeFetcher([{ status: 401 }])
    await expect(askCompany(GEM, ASK, 5000, fetcher, PAUSE)).rejects.toThrow()
    const problems = readProblems()
    expect(problems.length).toBeGreaterThan(0)
    const p = problems[0]
    expect(p.details?.company).toBe("Google Gemini")
    expect(p.details?.model).toBe("gemini-2.0-flash")
    expect(p.details?.status).toBe("401")
    expect(JSON.stringify(readProblems())).not.toContain(KEY)
  })
})
