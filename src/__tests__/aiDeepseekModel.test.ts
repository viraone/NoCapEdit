import { describe, expect, it, vi, afterEach } from "vitest"
import { chatRequest, currentModel } from "@/lib/ai/keyProviders"
import { pickModel, suggestedModel } from "@/lib/ai/keyReplies"
import { loadKey } from "@/lib/ai/userKey"

const KEY = "test-key-0123456789"
const ask = { messages: [{ role: "user" as const, content: "hi" }], temperature: 0, maxTokens: 16 }

describe("currentModel", () => {
  it("maps deepseek-chat to deepseek-flash", () => {
    expect(currentModel("deepseek", "deepseek-chat")).toBe("deepseek-flash")
  })
  it("maps deepseek-reasoner to deepseek-flash", () => {
    expect(currentModel("deepseek", "deepseek-reasoner")).toBe("deepseek-flash")
  })
  it("trims before comparing", () => {
    expect(currentModel("deepseek", "  deepseek-chat  ")).toBe("deepseek-flash")
  })
  it("leaves other deepseek models unchanged", () => {
    expect(currentModel("deepseek", "deepseek-flash")).toBe("deepseek-flash")
    expect(currentModel("deepseek", "some-other")).toBe("some-other")
  })
  it("leaves other companies unchanged", () => {
    expect(currentModel("openrouter", "deepseek-chat")).toBe("deepseek-chat")
    expect(currentModel("openai", "deepseek-chat")).toBe("deepseek-chat")
  })
})

describe("chatRequest deepseek", () => {
  it("deepseek-chat becomes deepseek-flash with thinking disabled", () => {
    const r = chatRequest("deepseek", KEY, "deepseek-chat", ask)
    const body = JSON.parse(r.body!)
    expect(body.model).toBe("deepseek-flash")
    expect(body.thinking).toEqual({ type: "disabled" })
  })
  it("openrouter keeps deepseek-chat and has no thinking", () => {
    const r = chatRequest("openrouter", KEY, "deepseek-chat", ask)
    const body = JSON.parse(r.body!)
    expect(body.model).toBe("deepseek-chat")
    expect(body.thinking).toBeUndefined()
  })
})

describe("pickModel deepseek", () => {
  it("picks deepseek-flash if listed", () => {
    expect(pickModel("deepseek", ["deepseek-chat", "deepseek-flash"])).toBe("deepseek-flash")
  })
  it("falls back to first if not listed", () => {
    expect(pickModel("deepseek", ["deepseek-chat", "other"])).toBe("deepseek-chat")
  })
})

describe("suggestedModel deepseek", () => {
  it("is deepseek-flash", () => {
    expect(suggestedModel("deepseek")).toBe("deepseek-flash")
  })
})

describe("loadKey deepseek migration", () => {
  afterEach(() => { vi.unstubAllGlobals() })
  it("reads old deepseek-chat as deepseek-flash without writing", () => {
    const store = new Map<string, string>()
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
      removeItem: (k: string) => { store.delete(k) },
    }
    vi.stubGlobal("window", { localStorage: fakeStorage, addEventListener() {}, removeEventListener() {} })
    
    // Save with old model name directly to storage to simulate old state
    store.set("nocap.aiKey.v1", JSON.stringify({ company: "deepseek", key: KEY, model: "deepseek-chat", pictures: false }))
    
    const loaded = loadKey()
    expect(loaded?.model).toBe("deepseek-flash")
    
    // Verify storage was not modified
    const raw = store.get("nocap.aiKey.v1")
    expect(raw).toBeDefined()
    expect(JSON.parse(raw!).model).toBe("deepseek-chat")
  })
})
