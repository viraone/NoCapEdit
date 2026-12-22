import { create } from "zustand";

interface DoneFlashState {
  at: number | null;
  flash: (at: number | null) => void;
  clear: () => void;
}

let timerId: ReturnType<typeof setTimeout> | null = null;

export const useDoneFlash = create<DoneFlashState>((set) => ({
  at: null,
  flash: (at: number | null) => {
    if (at === null) return;
    if (timerId !== null) {
      clearTimeout(timerId);
    }
    set({ at });
    timerId = setTimeout(() => {
      set({ at: null });
      timerId = null;
    }, 4000);
  },
  clear: () => {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    set({ at: null });
  },
}));
