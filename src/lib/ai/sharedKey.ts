/**
 * The user's one saved key (userKey.ts) is the single key the Reels tool uses too.
 *
 * A saved key must only ever reach its own company. The Reels provider "openai"
 * means "OpenAI-compatible" and has a base address apiBase: it belongs to company
 * "openai" only when apiBase is https://api.openai.com/v1, to "openrouter" only
 * when it is https://openrouter.ai/api/v1, and otherwise it is the user's own
 * server and belongs to no company.
 */
import { loadKey, saveKey, removeKey, KEY_STORAGE } from "@/lib/ai/userKey"
import type { SavedKey } from "@/lib/ai/userKey"
import type { CompanyId } from "@/lib/ai/keyProviders"
import { QWEN_BASE } from "@/lib/ai/keyProviders"
import {
  loadAiSettings,
  saveAiSettings,
  DEFAULT_AI_SETTINGS,
} from "@/lib/edit/aiHighlights"
import type { AiSettings } from "@/lib/edit/aiHighlights"

const OPENAI_BASE = "https://api.openai.com/v1"
const OPENROUTER_BASE = "https://openrouter.ai/api/v1"
const SETTINGS_ITEM = "reelflow.ai"
const MOVED_ITEM = "nocap.aiKey.moved.v1"
const MODEL_MOVED_ITEM = "nocap.aiKey.model.v1"

function normBase(base: string): string {
  return base.trim().replace(/\/+$/, "")
}

function markMoved(): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(MOVED_ITEM, "1")
    }
  } catch {
    /* ignore */
  }
}

function markModelMoved(): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(MODEL_MOVED_ITEM, "1")
    }
  } catch {
    /* ignore */
  }
}

function isModelMoved(): boolean {
  try {
    if (typeof window !== "undefined") {
      return window.localStorage.getItem(MODEL_MOVED_ITEM) === "1"
    }
  } catch {
    /* ignore */
  }
  return false
}

/** Which company the Reels choice talks to; null for ollama, xai and the user's own server. */
export function companyOfChoice(settings: AiSettings): CompanyId | null {
  switch (settings.provider) {
    case "gemini":
      return "gemini"
    case "anthropic":
      return "anthropic"
    case "deepseek":
      return "deepseek"
    case "openai": {
      const base = normBase(settings.apiBase)
      if (base === OPENAI_BASE) return "openai"
      if (base === OPENROUTER_BASE) return "openrouter"
      if (base === normBase(QWEN_BASE)) return "qwen"
      return null
    }
    default:
      return null
  }
}

/** Sets the Reels model field for the saved key's company, if that company is the one Reels talks to. */
function applyModelForCompany(settings: AiSettings, company: CompanyId, model: string): AiSettings {
  switch (company) {
    case "gemini": {
      const copy: AiSettings = { ...settings }
      copy.geminiModel = model
      return copy
    }
    case "anthropic": {
      const copy: AiSettings = { ...settings }
      copy.anthropicModel = model
      return copy
    }
    case "deepseek": {
      const copy: AiSettings = { ...settings }
      copy.deepseekModel = model
      return copy
    }
    case "openai":
    case "openrouter":
    case "qwen": {
      if (companyOfChoice({ ...settings, provider: "openai" }) === company) {
        const copy: AiSettings = { ...settings }
        copy.apiModel = model
        return copy
      }
      return settings
    }
  }
}

/** What Reels actually uses: the shared key when it belongs to the current choice. */
export function withSharedKey(settings: AiSettings, shared: SavedKey | null): AiSettings {
  if (!shared) return settings
  if (companyOfChoice(settings) !== shared.company) return settings
  const copy: AiSettings = { ...settings }
  switch (shared.company) {
    case "gemini":
      copy.geminiKey = shared.key
      break
    case "anthropic":
      copy.anthropicKey = shared.key
      break
    case "deepseek":
      copy.deepseekKey = shared.key
      break
    case "openai":
    case "openrouter":
    case "qwen":
      copy.apiKey = shared.key
      if (shared.company === "openrouter" && !settings.apiModel.includes("/")) {
        copy.apiModel = shared.model
      }
      if (shared.company === "qwen" && !settings.apiModel.startsWith("qwen")) {
        copy.apiModel = shared.model
      }
      break
  }
  return copy
}

/** The trimmed key Reels has stored itself for its current choice. */
export function ownReelsKey(settings: AiSettings): string {
  switch (settings.provider) {
    case "gemini":
      return settings.geminiKey.trim()
    case "anthropic":
      return settings.anthropicKey.trim()
    case "deepseek":
      return settings.deepseekKey.trim()
    case "openai":
      return settings.apiKey.trim()
    case "xai":
      return settings.xaiKey.trim()
    default:
      return ""
  }
}

/** Moves the Reels choice to the saved key's company. Never writes the key itself. */
export function switchToKey(settings: AiSettings, shared: SavedKey): AiSettings {
  const copy: AiSettings = { ...settings }
  switch (shared.company) {
    case "gemini":
    case "anthropic":
    case "deepseek":
      copy.provider = shared.company
      break
    case "openai":
    case "openrouter": {
      const official = shared.company === "openai" ? OPENAI_BASE : OPENROUTER_BASE
      const base = normBase(settings.apiBase)
      const ownServer = base !== OPENAI_BASE && base !== OPENROUTER_BASE && base !== normBase(QWEN_BASE)
      if (ownServer && (settings.provider === "openai" || settings.apiKey.trim() !== "")) {
        return settings
      }
      copy.provider = "openai"
      copy.apiBase = official
      if (base !== official) {
        copy.apiKey = ""
      }
      if (companyOfChoice({ ...settings, provider: "openai" }) !== shared.company) {
        copy.apiModel = shared.model
      }
      break
    }
    case "qwen": {
      const official = normBase(QWEN_BASE)
      const base = normBase(settings.apiBase)
      const ownServer = base !== OPENAI_BASE && base !== OPENROUTER_BASE && base !== official
      if (ownServer && (settings.provider === "openai" || settings.apiKey.trim() !== "")) {
        return settings
      }
      copy.provider = "openai"
      copy.apiBase = official
      if (base !== official) {
        copy.apiKey = ""
      }
      if (!settings.apiModel.startsWith("qwen")) {
        copy.apiModel = shared.model
      }
      break
    }
  }
  return copy
}

/** A key typed into Reels in the past that can become the shared one. */
export function keyFromReels(settings: AiSettings): { company: CompanyId; key: string; model: string } | null {
  const candidates: { company: CompanyId; key: string; model: string }[] = []
  const current = companyOfChoice(settings)
  if (current) candidates.push({ company: current, key: ownReelsKey(settings), model: activeModelFor(settings, current) })
  candidates.push({ company: "gemini", key: settings.geminiKey.trim(), model: settings.geminiModel })
  candidates.push({ company: "anthropic", key: settings.anthropicKey.trim(), model: settings.anthropicModel })
  candidates.push({ company: "deepseek", key: settings.deepseekKey.trim(), model: settings.deepseekModel })
  const base = normBase(settings.apiBase)
  if (base === OPENAI_BASE) candidates.push({ company: "openai", key: settings.apiKey.trim(), model: settings.apiModel })
  else if (base === OPENROUTER_BASE) candidates.push({ company: "openrouter", key: settings.apiKey.trim(), model: settings.apiModel })
  else if (base === normBase(QWEN_BASE)) candidates.push({ company: "qwen", key: settings.apiKey.trim(), model: settings.apiModel })
  for (const c of candidates) {
    if (c.key) {
      const fallback = fallbackModelFor(c.company)
      return { company: c.company, key: c.key, model: c.model || fallback }
    }
  }
  return null
}

function fallbackModelFor(company: CompanyId): string {
  switch (company) {
    case "gemini":
      return DEFAULT_AI_SETTINGS.geminiModel
    case "anthropic":
      return DEFAULT_AI_SETTINGS.anthropicModel
    case "deepseek":
      return DEFAULT_AI_SETTINGS.deepseekModel
    case "openai":
    case "openrouter":
    case "qwen":
      return DEFAULT_AI_SETTINGS.apiModel
  }
}

function activeModelFor(settings: AiSettings, company: CompanyId): string {
  switch (company) {
    case "gemini":
      return settings.geminiModel
    case "anthropic":
      return settings.anthropicModel
    case "deepseek":
      return settings.deepseekModel
    case "openai":
    case "openrouter":
    case "qwen":
      return settings.apiModel
  }
}

/** A copy with Reels' own key for that company blanked. */
export function withoutCompanyKey(settings: AiSettings, company: CompanyId): AiSettings {
  const copy: AiSettings = { ...settings }
  switch (company) {
    case "gemini":
      copy.geminiKey = ""
      break
    case "anthropic":
      copy.anthropicKey = ""
      break
    case "deepseek":
      copy.deepseekKey = ""
      break
    case "openai":
    case "openrouter": {
      const official = company === "openai" ? OPENAI_BASE : OPENROUTER_BASE
      if (normBase(settings.apiBase) === official) copy.apiKey = ""
      break
    }
    case "qwen": {
      if (normBase(settings.apiBase) === normBase(QWEN_BASE)) copy.apiKey = ""
      break
    }
  }
  return copy
}

function blankKeysEqual(settings: AiSettings, value: string): AiSettings {
  if (!value) return settings
  const copy: AiSettings = { ...settings }
  if (copy.geminiKey === value) copy.geminiKey = ""
  if (copy.anthropicKey === value) copy.anthropicKey = ""
  if (copy.deepseekKey === value) copy.deepseekKey = ""
  if (copy.apiKey === value) copy.apiKey = ""
  if (copy.xaiKey === value) copy.xaiKey = ""
  return copy
}

/** Remember the shared key and move the Reels settings onto it. */
export function saveSharedKey(entry: Parameters<typeof saveKey>[0]): boolean {
  const previous = loadKey()
  if (!saveKey(entry)) return false
  const saved = loadKey()
  if (!saved) return true
  const changed = !previous || previous.company !== saved.company || previous.key !== saved.key || previous.model !== saved.model
  if (changed) {
    let settings = loadAiSettings()
    if (previous && previous.key !== saved.key) {
      settings = blankKeysEqual(settings, previous.key)
    }
    if (!previous || previous.company !== saved.company || previous.key !== saved.key) {
      settings = withoutCompanyKey(settings, saved.company)
      settings = switchToKey(settings, saved)
    }
    settings = applyModelForCompany(settings, saved.company, saved.model)
    saveAiSettings(settings)
  }
  markMoved()
  markModelMoved()
  notify()
  return true
}

/** Forget the shared key and drop its copies from the Reels settings. */
export function removeSharedKey(): void {
  const previous = loadKey()
  removeKey()
  if (previous) {
    let settings = loadAiSettings()
    settings = withoutCompanyKey(settings, previous.company)
    settings = blankKeysEqual(settings, previous.key)
    saveAiSettings(settings)
  }
  markMoved()
  notify()
}

/** Runs once per browser: move an old Reels-only key into the shared store. */
export function bringOverOldKeys(): void {
  if (typeof window === "undefined") return
  if ((window as { nocapDesktop?: unknown }).nocapDesktop) return
  let storage: Storage | null = null
  try {
    storage = window.localStorage
  } catch {
    return
  }
  if (!storage) return
  let marked: string | null
  try {
    marked = storage.getItem(MOVED_ITEM)
  } catch {
    return
  }
  if (marked === "1") {
    catchUpModel()
    return
  }
  const shared = loadKey()
  const settings = loadAiSettings()
  let wrote = false
  if (!shared) {
    const found = keyFromReels(settings)
    if (found) {
      if (!saveKey({ ...found, pictures: false })) return
      wrote = true
      const fresh = loadKey()
      if (fresh && settings.provider !== "ollama" && ownReelsKey(settings) === "") {
        saveAiSettings(switchToKey(settings, fresh))
      }
    }
  } else {
    let hasItem = false
    try {
      hasItem = storage.getItem(SETTINGS_ITEM) !== null
    } catch {
      /* ignore */
    }
    const choice = companyOfChoice(settings)
    if (!hasItem || (choice !== null && choice !== shared.company && ownReelsKey(settings) === "")) {
      saveAiSettings(switchToKey(settings, shared))
      wrote = true
    }
  }
  markMoved()
  catchUpModel()
  if (wrote) notify()
}

function catchUpModel(): void {
  if (isModelMoved()) return
  markModelMoved()
  const shared = loadKey()
  if (!shared) return
  const settings = loadAiSettings()

  let hasItem = false
  try {
    if (typeof window !== "undefined") {
      hasItem = window.localStorage.getItem(SETTINGS_ITEM) !== null
    }
  } catch {
    /* ignore */
  }

  if (!hasItem) {
    let next = switchToKey(settings, shared)
    next = applyModelForCompany(next, shared.company, shared.model)
    saveAiSettings(next)
    notify()
    return
  }

  let defaultModel = ""
  switch (shared.company) {
    case "gemini":
      defaultModel = DEFAULT_AI_SETTINGS.geminiModel
      break
    case "anthropic":
      defaultModel = DEFAULT_AI_SETTINGS.anthropicModel
      break
    case "deepseek":
      defaultModel = DEFAULT_AI_SETTINGS.deepseekModel
      break
    case "openai":
    case "openrouter":
    case "qwen":
      defaultModel = DEFAULT_AI_SETTINGS.apiModel
      break
  }
  let currentModel = ""
  switch (shared.company) {
    case "gemini":
      currentModel = settings.geminiModel
      break
    case "anthropic":
      currentModel = settings.anthropicModel
      break
    case "deepseek":
      currentModel = settings.deepseekModel
      break
    case "openai":
    case "openrouter":
    case "qwen":
      currentModel = settings.apiModel
      break
  }
  if (currentModel !== defaultModel) return
  const next = applyModelForCompany(settings, shared.company, shared.model)
  if (next !== settings) {
    saveAiSettings(next)
    notify()
  }
}

type Listener = () => void
const listeners = new Set<Listener>()

function notify() {
  for (const l of listeners) l()
}

/** Called after the shared key or the Reels settings change, including from other tabs. */
export function subscribeSharedKey(listener: () => void): () => void {
  listeners.add(listener)
  const handler = (e: StorageEvent) => {
    if (e.key === KEY_STORAGE || e.key === SETTINGS_ITEM || e.key === null) {
      listener()
    }
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handler)
  }
  return () => {
    listeners.delete(listener)
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handler)
    }
  }
}
