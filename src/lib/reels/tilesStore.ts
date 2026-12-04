import { create } from "zustand";
import type { ReelSort } from "@/lib/reels/tileData";

interface ReelTilesState {
  slot: HTMLElement | null;
  shown: boolean;
  sort: ReelSort;
  onlyWithoutResults: boolean;
  setSlot: (slot: HTMLElement | null) => void;
  setShown: (shown: boolean) => void;
  setSort: (s: ReelSort) => void;
  setOnlyWithoutResults: (v: boolean) => void;
}

export const useReelTiles = create<ReelTilesState>((set) => ({
  slot: null,
  shown: false,
  sort: "score",
  onlyWithoutResults: false,
  setSlot: (slot) => set({ slot }),
  setShown: (shown) => set({ shown }),
  setSort: (s) => set({ sort: s }),
  setOnlyWithoutResults: (v) => set({ onlyWithoutResults: v }),
}));
