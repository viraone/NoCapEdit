/**
 * Whether the Schedule window is open. The window itself lives in ScheduleHost (desktop app only);
 * the Instagram tool's "Schedule a Story" button opens it with `show()`.
 */
import { create } from "zustand";

interface ScheduleWindowState {
  open: boolean;
  /** A Story or Post / Reel window is open; Scheduled Stories must not open over it. */
  held: boolean;
  /** Someone asked for Schedule while held; the request was refused. */
  refused: boolean;
  /** What the window was opened for; null means the default (Scheduled Stories). */
  start: "post" | null;
  show(start?: "post"): void;
  hide(): void;
  /** Mark a Story or Post / Reel window as open (true) or closed (false); clears refused. */
  setHeld(held: boolean): void;
}

export const useScheduleWindow = create<ScheduleWindowState>((set) => ({
  open: false,
  held: false,
  refused: false,
  start: null,
  show: (start) =>
    set((s) => (s.held ? { refused: true } : { open: true, start: start ?? null })),
  hide: () => set({ open: false, start: null }),
  setHeld: (held) => set({ held, refused: false }),
}));
