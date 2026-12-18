import { create } from "zustand";

interface TryCut {
  clipId: string | null;
  /** Where the playhead was when the panel opened, to put it back on closing. */
  returnTo: number;
  open: (clipId: string, returnTo: number) => void;
  close: () => void;
}

/** Which clip's join the "Try the cut" panel is showing; null while it is closed. */
export const useTryCut = create<TryCut>((set) => ({
  clipId: null,
  returnTo: 0,
  open: (clipId, returnTo) => set({ clipId, returnTo }),
  close: () => set({ clipId: null }),
}));
