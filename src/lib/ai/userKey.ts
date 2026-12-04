import { CompanyId, companyById, cleanKey, validModel, currentModel } from "@/lib/ai/keyProviders"

export const KEY_STORAGE = "nocap.aiKey.v1"

export interface SavedKey {
  company: CompanyId
  key: string
  model: string
  pictures: boolean
}

type Listener = () => void
const listeners = new Set<Listener>()

function notify() {
  for (const l of listeners) l()
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readRaw(): string | null {
  const storage = getStorage()
  if (!storage) return null
  try {
    return storage.getItem(KEY_STORAGE)
  } catch {
    return null
  }
}

function writeRaw(value: string): boolean {
  const storage = getStorage()
  if (!storage) return false
  try {
    storage.setItem(KEY_STORAGE, value)
    return true
  } catch {
    return false
  }
}

function removeRaw(): void {
  const storage = getStorage()
  if (!storage) return
  try {
    storage.removeItem(KEY_STORAGE)
  } catch {
    // ignore
  }
}

export function loadKey(): SavedKey | null {
  const raw = readRaw()
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const company = parsed.company
    if (typeof company !== "string") return null
    const companyInfo = companyById(company)
    if (!companyInfo) return null
    const key = cleanKey(parsed.key)
    if (key === null) return null
    const model = parsed.model
    if (!validModel(company as CompanyId, model)) return null
    const pictures = parsed.pictures === true
    const finalModel = currentModel(company as CompanyId, model as string)
    return { company: company as CompanyId, key, model: finalModel, pictures }
  } catch {
    return null
  }
}

export function saveKey(entry: { company: CompanyId; key: string; model: string; pictures?: boolean }): boolean {
  const companyInfo = companyById(entry.company)
  if (!companyInfo) return false
  const key = cleanKey(entry.key)
  if (key === null) return false
  if (!validModel(entry.company, entry.model)) return false

  let pictures = false
  if (typeof entry.pictures === "boolean") {
    pictures = entry.pictures
  } else {
    const old = loadKey()
    if (old && old.company === entry.company && old.pictures) {
      pictures = true
    }
  }

  if (!companyInfo.pictures) {
    pictures = false
  }

  const saved: SavedKey = { company: entry.company, key, model: entry.model, pictures }
  const ok = writeRaw(JSON.stringify(saved))
  if (ok) notify()
  return ok
}

export function removeKey(): void {
  removeRaw()
  notify()
}

export function allowPictures(company: CompanyId): boolean {
  const current = loadKey()
  if (!current || current.company !== company) return false
  const companyInfo = companyById(company)
  if (!companyInfo || !companyInfo.pictures) return false
  if (current.pictures) return true

  const updated: SavedKey = { ...current, pictures: true }
  const ok = writeRaw(JSON.stringify(updated))
  if (ok) notify()
  return ok
}

export function subscribeKey(listener: () => void): () => void {
  listeners.add(listener)
  const handler = (e: StorageEvent) => {
    if (e.key === KEY_STORAGE || e.key === null) {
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
