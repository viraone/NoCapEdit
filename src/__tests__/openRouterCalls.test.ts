import { describe, it, expect } from "vitest"
import { listOpenRouterModels, openRouterCredit } from "@/lib/ai/openRouterCalls"
import type { Fetcher } from "@/lib/ai/keyCalls"

const KEY = "test-key-0123456789"
const USER_MODELS = "https://openrouter.ai/api/v1/models/user"
const ALL_MODELS = "https://openrouter.ai/api/v1/models"
const POPULAR = "https://openrouter.ai/api/v1/models?sort=most-popular&limit=40"
const CREDITS = "https://openrouter.ai/api/v1/credits"
const KEY_INFO = "https://openrouter.ai/api/v1/key"

type Call = { url: string; headers: Record<string, string> }

function makeFetcher(routes: Record<string, { status: number; body: unknown }>): { fetcher: Fetcher; calls: Call[] } {
  const calls: Call[] = []
  const fetcher: Fetcher = (url, init) => {
    const headers = (init.headers ?? {}) as Record<string, string>
    calls.push({ url, headers })
    const route = routes[url]
    if (!route) {
      return Promise.resolve(new Response(JSON.stringify({ error: { message: "not found" } }), { status: 404 }))
    }
    return Promise.resolve(new Response(JSON.stringify(route.body), { status: route.status }))
  }
  return { fetcher, calls }
}

const validModelBody = {
  data: [
    { id: "openai/gpt-4o", name: "OpenAI: GPT-4o", architecture: { input_modalities: ["text", "image"], output_modalities: ["text"] }, pricing: { prompt: "0.0025", completion: "0.01" }, context_length: 128000 },
    { id: "anthropic/claude-3", name: "Anthropic: Claude 3", architecture: { input_modalities: ["text"], output_modalities: ["text"] }, pricing: { prompt: "0.008", completion: "0.024" }, context_length: 200000 },
  ],
}

const popularBody = {
  data: [
    { id: "openai/gpt-4o" },
    { id: "anthropic/claude-3" },
  ],
}

describe("listOpenRouterModels", () => {
  it("case 1: USER_MODELS 200 with models, POPULAR 200", async () => {
    const { fetcher, calls } = makeFetcher({
      [USER_MODELS]: { status: 200, body: validModelBody },
      [POPULAR]: { status: 200, body: popularBody },
    })
    const result = await listOpenRouterModels(KEY, fetcher)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.mine).toBe(true)
      expect(result.models.length).toBe(2)
      expect(result.popular).toEqual(["openai/gpt-4o", "anthropic/claude-3"])
    }
    const allModelsCall = calls.find((c) => c.url === ALL_MODELS)
    expect(allModelsCall).toBeUndefined()
    const userCall = calls.find((c) => c.url === USER_MODELS)
    expect(userCall?.headers.authorization).toContain(KEY)
    const popularCall = calls.find((c) => c.url === POPULAR)
    expect(popularCall?.headers.authorization).toBeUndefined()
    for (const c of calls) {
      expect(c.url).not.toContain(KEY)
    }
  })

  it("case 2: USER_MODELS 404, ALL_MODELS 200 with models", async () => {
    const { fetcher } = makeFetcher({
      [USER_MODELS]: { status: 404, body: { error: { message: "not found" } } },
      [ALL_MODELS]: { status: 200, body: validModelBody },
      [POPULAR]: { status: 200, body: popularBody },
    })
    const result = await listOpenRouterModels(KEY, fetcher)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.mine).toBe(false)
    }
  })

  it("case 3: USER_MODELS 200 with empty data, ALL_MODELS 200 with models", async () => {
    const { fetcher } = makeFetcher({
      [USER_MODELS]: { status: 200, body: { data: [] } },
      [ALL_MODELS]: { status: 200, body: validModelBody },
      [POPULAR]: { status: 200, body: popularBody },
    })
    const result = await listOpenRouterModels(KEY, fetcher)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.mine).toBe(false)
    }
  })

  it("case 4: USER_MODELS 401 -> ok false, why includes did not accept the key", async () => {
    const { fetcher, calls } = makeFetcher({
      [USER_MODELS]: { status: 401, body: { error: { message: "bad key" } } },
      [POPULAR]: { status: 200, body: popularBody },
    })
    const result = await listOpenRouterModels(KEY, fetcher)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.why).toContain("did not accept the key")
    }
    const allModelsCall = calls.find((c) => c.url === ALL_MODELS)
    expect(allModelsCall).toBeUndefined()
  })

  it("case 5: POPULAR 500 while USER_MODELS fine -> ok true, popular []", async () => {
    const { fetcher } = makeFetcher({
      [USER_MODELS]: { status: 200, body: validModelBody },
      [POPULAR]: { status: 500, body: { error: { message: "server error" } } },
    })
    const result = await listOpenRouterModels(KEY, fetcher)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.popular).toEqual([])
    }
  })

  it("case 6: USER_MODELS 404, ALL_MODELS 200 with empty data -> ok false", async () => {
    const { fetcher } = makeFetcher({
      [USER_MODELS]: { status: 404, body: { error: { message: "not found" } } },
      [ALL_MODELS]: { status: 200, body: { data: [] } },
      [POPULAR]: { status: 200, body: popularBody },
    })
    const result = await listOpenRouterModels(KEY, fetcher)
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.why).toBe("OpenRouter listed no models for this key.")
    }
  })
})

describe("openRouterCredit", () => {
  it("case 7: CREDITS 200 balance, KEY_INFO 200 -> balance", async () => {
    const { fetcher } = makeFetcher({
      [CREDITS]: { status: 200, body: { data: { total_credits: 10, total_usage: 4 } } },
      [KEY_INFO]: { status: 200, body: { data: { limit_remaining: null, usage: 4, is_free_tier: false } } },
    })
    const result = await openRouterCredit(KEY, fetcher)
    expect(result).toEqual({ kind: "balance", left: 6 })
  })

  it("case 8: CREDITS 403, KEY_INFO 200 with limit_remaining -> keyLimit", async () => {
    const { fetcher } = makeFetcher({
      [CREDITS]: { status: 403, body: { error: { message: "forbidden" } } },
      [KEY_INFO]: { status: 200, body: { data: { limit_remaining: 2, usage: 1, is_free_tier: false } } },
    })
    const result = await openRouterCredit(KEY, fetcher)
    expect(result).toEqual({ kind: "keyLimit", left: 2 })
  })

  it("case 9: both 500 -> null", async () => {
    const { fetcher } = makeFetcher({
      [CREDITS]: { status: 500, body: { error: { message: "server error" } } },
      [KEY_INFO]: { status: 500, body: { error: { message: "server error" } } },
    })
    const result = await openRouterCredit(KEY, fetcher)
    expect(result).toBeNull()
  })
})

