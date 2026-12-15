import { create } from "zustand";
import { useCoach } from "@/lib/coach/coachStore";

export type Before = { good: number; bad: number };

type MeasureWindowState = {
  open: boolean;
  before: Before | null;
  show(before: Before | null): void;
  hide(): void;
};

export const useMeasureWindow = create<MeasureWindowState>((set) => ({
  open: false,
  before: null,
  show(before) {
    set({ open: true, before });
  },
  hide() {
    set({ open: false });
  },
}));

// What every "Measure again" button calls: remember the score as it is now, open the window, start the measuring.
export function measureAgain(): void {
  const verdict = useCoach.getState().verdict;
  const before = verdict ? { good: verdict.good.length, bad: verdict.bad.length } : null;
  useMeasureWindow.getState().show(before);
  void useCoach.getState().run();
}
