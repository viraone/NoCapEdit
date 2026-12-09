import { create } from "zustand"
import type { CompanyId } from "@/lib/ai/keyProviders"
import { loadKey } from "@/lib/ai/userKey"

interface KeyUiState {
  windowOpen: boolean
  asking: CompanyId | null
  openChatAfterSave: boolean
  startAfterKey: (() => void) | null
  openWindow(opts?: { openChat?: boolean; then?: () => void }): void
  closeWindow(): void
  askPictures(company: CompanyId): Promise<boolean>
  answerPictures(yes: boolean): void
  dropQuestion(): void
  forgetNo(): void
}

let pending: Promise<boolean> | null = null
let resolvePending: ((yes: boolean) => void) | null = null
let pendingCompany: CompanyId | null = null
const rememberedNo = new Set<CompanyId>()

function settle(yes: boolean, remember: boolean): void {
  const company = pendingCompany
  const resolve = resolvePending
  pending = null
  resolvePending = null
  pendingCompany = null
  if (company && remember && !yes) rememberedNo.add(company)
  resolve?.(yes)
}

export const useKeyUi = create<KeyUiState>((set) => ({
  windowOpen: false,
  asking: null,
  openChatAfterSave: false,
  startAfterKey: null,

  openWindow(opts?: { openChat?: boolean; then?: () => void }): void {
    set({ windowOpen: true, openChatAfterSave: opts?.openChat === true, startAfterKey: opts?.then ?? null })
  },

  closeWindow(): void {
    const prev = useKeyUi.getState().startAfterKey
    set({ windowOpen: false, startAfterKey: null })
    if (prev !== null && loadKey() !== null) prev()
  },

  askPictures(company: CompanyId): Promise<boolean> {
    if (rememberedNo.has(company)) return Promise.resolve(false)
    if (pending && pendingCompany === company) return pending
    if (pending) settle(false, false)
    const promise = new Promise<boolean>((resolve) => {
      resolvePending = resolve
    })
    pending = promise
    pendingCompany = company
    set({ asking: company })
    return promise
  },

  answerPictures(yes: boolean): void {
    if (!pending) return
    settle(yes, true)
    set({ asking: null })
  },

  dropQuestion(): void {
    if (!pending) return
    settle(false, false)
    set({ asking: null })
  },

  forgetNo(): void {
    rememberedNo.clear()
  },
}))
