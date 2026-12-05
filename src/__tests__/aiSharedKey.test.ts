import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { loadKey, saveKey } from "@/lib/ai/userKey"
import { loadAiSettings, saveAiSettings, DEFAULT_AI_SETTINGS } from "@/lib/edit/aiHighlights"
import {
  withSharedKey,
  saveSharedKey,
  removeSharedKey,
  bringOverOldKeys,
  keyFromReels,
  companyOfChoice,
  switchToKey,
  withoutCompanyKey,
} from "@/lib/ai/sharedKey"
import { chatRequest, QWEN_BASE } from "@/lib/ai/keyProviders"
import { pickModel } from "@/lib/ai/keyReplies"

const KEY_STORAGE = "nocap.aiKey.v1"
const SETTINGS_ITEM = "reelflow.ai"
const MOVED_ITEM = "nocap.aiKey.moved.v1"
const GEMINI_KEY = "fake-gemini-key-000111222333"
const GEMINI_KEY2 = "fake-gemini-key-444555666777"
const ANTHROPIC_KEY = "fake-anthropic-key-000111222333"
const CUSTOM_KEY = "fake-custom-key-000111222333"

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

describe("sharedKey", () => {
  let store: Map<string, string>
  beforeEach(() => { store = stubStorage() })
  afterEach(() => { vi.unstubAllGlobals() })

  it("saving a Gemini key makes Reels use it without storing the key in reelflow.ai", () => {
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    const used = withSharedKey(loadAiSettings(), loadKey())
    expect(used.provider).toBe("gemini")
    expect(used.geminiKey).toBe(GEMINI_KEY)
    expect(store.get(SETTINGS_ITEM)).not.toContain(GEMINI_KEY)
  })

  it("changing to a second Gemini key is what Reels gets", () => {
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    saveSharedKey({ company: "gemini", key: GEMINI_KEY2, model: "gemini-3.5-flash-lite", pictures: false })
    const used = withSharedKey(loadAiSettings(), loadKey())
    expect(used.geminiKey).toBe(GEMINI_KEY2)
    expect(store.get(SETTINGS_ITEM)).not.toContain(GEMINI_KEY2)
  })

  it("removeSharedKey leaves no copy of the key and bringOverOldKeys does not bring it back", () => {
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    removeSharedKey()
    expect(store.get(KEY_STORAGE)).toBeUndefined()
    expect(store.get(SETTINGS_ITEM)).not.toContain(GEMINI_KEY)
    bringOverOldKeys()
    expect(loadKey()).toBeNull()
    expect(store.get(SETTINGS_ITEM)).not.toContain(GEMINI_KEY)
  })

  it("an old Reels-only Gemini key is moved to the shared store by bringOverOldKeys", () => {
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "gemini", geminiKey: GEMINI_KEY })
    bringOverOldKeys()
    const saved = loadKey()
    expect(saved?.company).toBe("gemini")
    expect(saved?.key).toBe(GEMINI_KEY)
    expect(store.get(MOVED_ITEM)).toBe("1")
  })

  it("an existing shared key is never overwritten by bringOverOldKeys", () => {
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "gemini", geminiKey: GEMINI_KEY2 })
    bringOverOldKeys()
    expect(loadKey()?.key).toBe(GEMINI_KEY)
  })

  it("a key for a custom apiBase is never moved and never replaced by a shared OpenAI key", () => {
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "openai", apiBase: "https://my.server/v1", apiKey: CUSTOM_KEY })
    bringOverOldKeys()
    expect(loadKey()).toBeNull()
    saveSharedKey({ company: "openai", key: GEMINI_KEY, model: "gpt-4o-mini", pictures: false })
    const used = withSharedKey(loadAiSettings(), loadKey())
    expect(used.apiKey).toBe(CUSTOM_KEY)
  })

  it("a Reels Anthropic key survives removing a Gemini shared key", () => {
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "anthropic", anthropicKey: ANTHROPIC_KEY })
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    removeSharedKey()
    expect(loadAiSettings().anthropicKey).toBe(ANTHROPIC_KEY)
  })

  it("saving with only a new model leaves a Reels choice of ollama alone", () => {
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "ollama" })
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-2.5-flash", pictures: false })
    expect(loadAiSettings().provider).toBe("ollama")
  })

  it("removeSharedKey does not bring over an old Reels-only Anthropic key when a shared Gemini key exists", () => {
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "anthropic", anthropicKey: ANTHROPIC_KEY })
    saveKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    removeSharedKey()
    expect(loadKey()).toBeNull()
    expect(loadAiSettings().anthropicKey).toBe(ANTHROPIC_KEY)
  })

  it("switchToKey blanks the Reels apiKey when the apiBase changes to a different company", () => {
    saveAiSettings({
      ...DEFAULT_AI_SETTINGS,
      provider: "openai",
      apiBase: "https://api.openai.com/v1",
      apiKey: "fake-openai-key-000111222333",
    })
    saveSharedKey({ company: "openrouter", key: "fake-openrouter-key-000111222333", model: "some/model", pictures: false })
    const settings = loadAiSettings()
    expect(settings.apiBase).toBe("https://openrouter.ai/api/v1")
    expect(settings.apiKey).not.toBe("fake-openai-key-000111222333")
  })

  it("keyFromReels uses the provider's own default model when the model field is blank", () => {
    const settings = { ...DEFAULT_AI_SETTINGS, provider: "gemini" as const, geminiKey: GEMINI_KEY, geminiModel: "" }
    const found = keyFromReels(settings)
    expect(found?.model).toBe(DEFAULT_AI_SETTINGS.geminiModel)
  })

  it("qwen chat request uses QWEN_BASE, Bearer auth and enable_thinking false", () => {
    const req = chatRequest("qwen", "fake-qwen-key-000111222333", "qwen3.7-plus", {
      messages: [{ role: "user", content: "hi" }],
      temperature: 0.7,
      maxTokens: 100,
    })
    expect(req.url).toBe(`${QWEN_BASE}/chat/completions`)
    expect(req.headers.authorization).toBe("Bearer fake-qwen-key-000111222333")
    const body = JSON.parse(req.body!)
    expect(body.enable_thinking).toBe(false)
  })

  it("openrouter body has no enable_thinking", () => {
    const req = chatRequest("openrouter", "fake-openrouter-key-000111222333", "some/model", {
      messages: [{ role: "user", content: "hi" }],
      temperature: 0.7,
      maxTokens: 100,
    })
    const body = JSON.parse(req.body!)
    expect(body.enable_thinking).toBeUndefined()
  })

  it("pickModel for qwen picks highest version plus", () => {
    expect(pickModel("qwen", ["qwen3.5-plus", "qwen3.7-plus", "qwen4-plus"])).toBe("qwen4-plus")
    expect(pickModel("qwen", ["qwen3.7-plus-2026-01-01", "qwen3.7-plus"])).toBe("qwen3.7-plus")
    expect(pickModel("qwen", ["qwen-vl-plus", "qwen-plus"])).toBe("qwen-plus")
    expect(pickModel("qwen", ["qwen-turbo", "qwen-plus"])).toBe("qwen-plus")
    expect(pickModel("qwen", ["qwen-turbo"])).toBe("qwen-turbo")
    expect(pickModel("qwen", ["other"])).toBe("other")
  })

  it("companyOfChoice returns qwen for QWEN_BASE with trailing slash", () => {
    const settings = { ...DEFAULT_AI_SETTINGS, provider: "openai" as const, apiBase: `${QWEN_BASE}/` }
    expect(companyOfChoice(settings)).toBe("qwen")
  })

  it("switchToKey for qwen sets provider openai and apiBase QWEN_BASE", () => {
    const settings = { ...DEFAULT_AI_SETTINGS, provider: "openai" as const, apiBase: "https://api.openai.com/v1" }
    const shared = { company: "qwen" as const, key: "fake-qwen-key-000111222333", model: "qwen3.7-plus", pictures: true }
    const next = switchToKey(settings, shared)
    expect(next.provider).toBe("openai")
    expect(next.apiBase).toBe(QWEN_BASE)
    expect(next.apiModel).toBe("qwen3.7-plus")
  })

  it("switchToKey for qwen keeps apiModel if it already starts with qwen", () => {
    const settings = { ...DEFAULT_AI_SETTINGS, provider: "openai" as const, apiBase: QWEN_BASE, apiModel: "qwen-turbo" }
    const shared = { company: "qwen" as const, key: "fake-qwen-key-000111222333", model: "qwen3.7-plus", pictures: true }
    const next = switchToKey(settings, shared)
    expect(next.apiModel).toBe("qwen-turbo")
  })

  it("a saved qwen key is never put on the OpenAI address", () => {
    const settings = { ...DEFAULT_AI_SETTINGS, provider: "openai" as const, apiBase: "https://api.openai.com/v1", apiKey: "fake-openai-key-000111222333" }
    const shared = { company: "qwen" as const, key: "fake-qwen-key-000111222333", model: "qwen3.7-plus", pictures: true }
    const next = withSharedKey(settings, shared)
    expect(next.apiKey).toBe("fake-openai-key-000111222333")
  })

  it("withoutCompanyKey for qwen blanks apiKey only on QWEN_BASE", () => {
    const settings = { ...DEFAULT_AI_SETTINGS, provider: "openai" as const, apiBase: QWEN_BASE, apiKey: "fake-qwen-key-000111222333" }
    const next = withoutCompanyKey(settings, "qwen")
    expect(next.apiKey).toBe("")
    const settings2 = { ...DEFAULT_AI_SETTINGS, provider: "openai" as const, apiBase: "https://api.openai.com/v1", apiKey: "fake-qwen-key-000111222333" }
    const next2 = withoutCompanyKey(settings2, "qwen")
    expect(next2.apiKey).toBe("fake-qwen-key-000111222333")
  })

  it("keyFromReels finds qwen key on QWEN_BASE", () => {
    const settings = { ...DEFAULT_AI_SETTINGS, provider: "openai" as const, apiBase: QWEN_BASE, apiKey: "fake-qwen-key-000111222333", apiModel: "qwen3.7-plus" }
    const found = keyFromReels(settings)
    expect(found?.company).toBe("qwen")
    expect(found?.key).toBe("fake-qwen-key-000111222333")
    expect(found?.model).toBe("qwen3.7-plus")
  })

  it("new gemini key sets geminiModel", () => {
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    expect(loadAiSettings().geminiModel).toBe("gemini-3.5-flash-lite")
  })

  it("model-only change updates geminiModel and keeps provider ollama", () => {
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "ollama" })
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-2.5-flash", pictures: false })
    const settings = loadAiSettings()
    expect(settings.provider).toBe("ollama")
    expect(settings.geminiModel).toBe("gemini-2.5-flash")
  })

  it("identical re-save keeps a model the user picked in Reels", () => {
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "gemini", geminiKey: GEMINI_KEY, geminiModel: "user-picked" })
    saveSharedKey({ company: "gemini", key: GEMINI_KEY, model: "gemini-3.5-flash-lite", pictures: false })
    expect(loadAiSettings().geminiModel).toBe("user-picked")
  })

  it("openai on the official base sets apiModel", () => {
    saveSharedKey({ company: "openai", key: "fake-openai-key-000111222333", model: "gpt-5-mini", pictures: false })
    expect(loadAiSettings().apiModel).toBe("gpt-5-mini")
  })

  it("openai saved while Reels is on custom base leaves apiModel unchanged", () => {
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "openai", apiBase: "http://my.box/v1", apiKey: CUSTOM_KEY })
    saveSharedKey({ company: "openai", key: "fake-openai-key-000111222333", model: "gpt-5-mini", pictures: false })
    expect(loadAiSettings().apiModel).toBe(DEFAULT_AI_SETTINGS.apiModel)
  })

  it("catch-up turns default apiModel into saved model, leaves others alone, and does not run twice", () => {
    saveKey({ company: "openai", key: "fake-openai-key-000111222333", model: "gpt-5-mini", pictures: false })
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "openai", apiBase: "https://api.openai.com/v1", apiKey: "fake-openai-key-000111222333", apiModel: "gpt-4o-mini" })
    bringOverOldKeys()
    expect(loadAiSettings().apiModel).toBe("gpt-5-mini")
    
    saveKey({ company: "openai", key: "fake-openai-key-000111222333", model: "gpt-5-mini", pictures: false })
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "openai", apiBase: "https://api.openai.com/v1", apiKey: "fake-openai-key-000111222333", apiModel: "gpt-4.1" })
    bringOverOldKeys()
    expect(loadAiSettings().apiModel).toBe("gpt-4.1")
  })

  it("catch-up runs when moved flag is already set", () => {
    store.set(MOVED_ITEM, "1")
    saveKey({ company: "openai", key: "fake-openai-key-000111222333", model: "gpt-5-mini", pictures: false })
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "openai", apiBase: "https://api.openai.com/v1", apiKey: "fake-openai-key-000111222333", apiModel: "gpt-4o-mini" })
    bringOverOldKeys()
    expect(loadAiSettings().apiModel).toBe("gpt-5-mini")
  })

  it("catch-up with no settings item switches provider to shared key company and applies model", () => {
    store.set(MOVED_ITEM, "1")
    saveKey({ company: "anthropic", key: ANTHROPIC_KEY, model: "claude-opus-5-5", pictures: false })
    bringOverOldKeys()
    const settings = loadAiSettings()
    expect(settings.provider).toBe("anthropic")
    expect(settings.anthropicModel).toBe("claude-opus-5-5")
    expect(settings.anthropicKey).toBe("")
  })

  it("catch-up with no settings item and deepseek key sets provider deepseek not ollama", () => {
    store.set(MOVED_ITEM, "1")
    saveKey({ company: "deepseek", key: "fake-deepseek-key-000111222333", model: DEFAULT_AI_SETTINGS.deepseekModel, pictures: false })
    bringOverOldKeys()
    const settings = loadAiSettings()
    expect(settings.provider).toBe("deepseek")
    expect(settings.deepseekModel).toBe(DEFAULT_AI_SETTINGS.deepseekModel)
  })

  it("catch-up with existing settings item keeps provider and does not save when model unchanged", () => {
    saveAiSettings({ ...DEFAULT_AI_SETTINGS, provider: "ollama" })
    store.set(MOVED_ITEM, "1")
    saveKey({ company: "anthropic", key: ANTHROPIC_KEY, model: DEFAULT_AI_SETTINGS.anthropicModel, pictures: false })
    const before = store.get(SETTINGS_ITEM)
    bringOverOldKeys()
    const after = store.get(SETTINGS_ITEM)
    expect(after).toBe(before)
    expect(loadAiSettings().provider).toBe("ollama")
  })
})
