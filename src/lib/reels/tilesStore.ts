import { create } from "zustand";

interface ReelTilesState {
  slot: HTMLElement | null;
  shown: boolean;
  setSlot: (slot: HTMLElement | null) => void;
  setShown: (shown: boolean) => void;
}

export const useReelTiles = create<ReelTilesState>((set) => ({
  slot: null,
  shown: false,
  setSlot: (slot) => set({ slot }),
  setShown: (shown) => set({ shown }),
}));
