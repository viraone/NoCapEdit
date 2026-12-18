import { create } from "zustand";

const KEY = "reelflow.safeTrim";
const read = () => {
  try {
    return globalThis.localStorage?.getItem(KEY) === "on";
  } catch {
    return false;
  }
};

/** "Safe trim": dragging a clip's edges snaps to words and warns. Off until ticked; remembered. */
export const useSafeTrim = create<{ on: boolean; toggle: () => void }>((set, get) => ({
  on: read(),
  toggle: () => {
    const on = !get().on;
    try {
      globalThis.localStorage?.setItem(KEY, on ? "on" : "off");
    } catch {
      /* private window: it still works for this session */
    }
    set({ on });
  },
}));
