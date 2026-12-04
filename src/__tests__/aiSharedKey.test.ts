import { describe, it, expect, vi, beforeEach, afterEach } from "vitest"
import { loadKey, saveKey } from "@/lib/ai/userKey"
import { loadAiSettings, saveAiSettings, DEFAULT_AI_SETTINGS } from "@/lib/edit/aiHighlights"
import {
  withSharedKey,
  saveSharedKey,
  removeSharedKey,
  bringOverOldKeys,
  keyFromReels,
} from "@/lib/ai/sharedKey"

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
})
