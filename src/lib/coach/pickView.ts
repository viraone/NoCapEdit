import { create } from "zustand";

export type PickViewMode = "panel" | "timeline";

export const PICK_VIEW_KEY = "nocap.coachPickView";

export function readPickView(): PickViewMode | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(PICK_VIEW_KEY);
    if (raw === "panel" || raw === "timeline") {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function writePickView(mode: PickViewMode): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(PICK_VIEW_KEY, mode);
  } catch {
    // never throws
  }
}

export function clearPickView(): void {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(PICK_VIEW_KEY);
  } catch {
    // never throws
  }
}

export function effectivePickView(mode: PickViewMode | null): PickViewMode {
  return mode ?? "panel";
}

export const usePickView = create<{
  mode: PickViewMode | null;
  hydrated: boolean;
  init: () => void;
  setMode: (mode: PickViewMode) => void;
  reset: () => void;
}>((set) => ({
  mode: null,
  hydrated: false,
  init: () => {
    set({ mode: readPickView(), hydrated: true });
  },
  setMode: (mode: PickViewMode) => {
    writePickView(mode);
    set({ mode, hydrated: true });
  },
  reset: () => {
    clearPickView();
    set({ mode: null, hydrated: false });
  }
}));
