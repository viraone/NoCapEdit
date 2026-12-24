import { create } from "zustand";

interface DoneFlashState {
  at: number | null;
  label: string;
  preview: string | null;
  count: number;
  flash: (
    at: number | null,
    words?: { label?: string; preview?: string }
  ) => void;
  clear: () => void;
}

let timerId: ReturnType<typeof setTimeout> | null = null;

export const useDoneFlash = create<DoneFlashState>((set) => ({
  at: null,
  label: "Changed here",
  preview: null,
  count: 0,
  flash: (
    at: number | null,
    words?: { label?: string; preview?: string }
  ) => {
    if (at === null) return;
    if (timerId !== null) {
      clearTimeout(timerId);
    }
    set((state) => ({
      at,
      label: words?.label ?? "Changed here",
      preview: words?.preview ?? null,
      count: state.count + 1,
    }));
    timerId = setTimeout(() => {
      set({ at: null, preview: null });
      timerId = null;
    }, 4000);
  },
  clear: () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    set({ at: null, preview: null });
  },
}));
