/**
 * Whether the Schedule window is open. The window itself lives in ScheduleHost (desktop app only);
 * the Instagram tool's "Schedule a Story" button opens it with `show()`.
 */
import { create } from "zustand";
import type { ScheduleWanted } from "@/lib/schedule/scheduleBridge";

interface ScheduleWindowState {
  open: boolean;
  /** A Story or Post / Reel window is open; Scheduled Stories must not open over it. */
  held: boolean;
  /** Someone asked for Schedule while held; the request was refused. */
  refused: boolean;
  /** What the window was opened for; null means the default (Scheduled Stories). */
  start: "post" | null;
  /** A New Story form to open already filled in, asked for from the AI chat. */
  fill: ScheduleWanted | null;
  show(start?: "post"): void;
  /** Opens the window with a filled-in New Story form; refused when held. */
  showStory(wanted: ScheduleWanted): void;
  /** Returns the current fill and clears it. */
  takeFill(): ScheduleWanted | null;
  hide(): void;
  /** Mark a Story or Post / Reel window as open (true) or closed (false); clears refused. */
  setHeld(held: boolean): void;
}

export const useScheduleWindow = create<ScheduleWindowState>((set, get) => ({
  open: false,
  held: false,
  refused: false,
  start: null,
  fill: null,
  show: (start) =>
    set((s) => (s.held ? { refused: true } : { open: true, start: start ?? null, fill: null })),
  showStory: (wanted) =>
    set((s) => (s.held ? { refused: true } : { open: true, start: null, fill: wanted })),
  takeFill: () => {
    const fill = get().fill;
    set({ fill: null });
    return fill;
  },
  hide: () => set({ open: false, start: null, fill: null }),
  setHeld: (held) => set({ held, refused: false }),
}));
