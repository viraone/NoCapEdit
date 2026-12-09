import { loadKey } from "@/lib/ai/userKey"
import { useKeyUi } from "@/lib/ai/keyUiStore"

export function needsKeyFirst(input: { desktop: boolean; hasKey: boolean }): boolean {
  return input.desktop === false && input.hasKey === false
}

export function inDesktopApp(): boolean {
  return typeof window !== "undefined" && !!window.nocapDesktop?.phone
}

export function requireKey(action: () => void): void {
  const desktop = inDesktopApp()
  const hasKey = loadKey() !== null
  if (!needsKeyFirst({ desktop, hasKey })) {
    action()
    return
  }
  useKeyUi.getState().openWindow({ then: action })
}
