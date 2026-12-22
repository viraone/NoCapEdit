// Tiny zustand store so other parts of the page can watch when a "Before you post"
// box is ticked or unticked (the ticks themselves live in localStorage, which
// does not notify anyone when it changes).
import { create } from "zustand";

interface ReminderBusState {
  n: number;
  bump: () => void;
}

export const useReminderBus = create<ReminderBusState>((set, get) => ({
  n: 0,
  bump() {
    set({ n: get().n + 1 });
  },
}));
