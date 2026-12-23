import { create } from "zustand";

interface ModelUiState {
  open: boolean;
  /** Open on the "For picture jobs" side. */
  pictures: boolean;
  show(pictures?: boolean): void;
  hide(): void;
}

/** The "Pick a model" window: opened from the chat panel's model name and from a words-only warning. */
export const useModelUi = create<ModelUiState>((set) => ({
  open: false,
  pictures: false,
  show(pictures = false) {
    set({ open: true, pictures });
  },
  hide() {
    set({ open: false });
  },
}));
