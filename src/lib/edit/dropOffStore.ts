import { create } from "zustand";
import type { VideoProject } from "@/lib/models/project";
import type { Drop } from "./retentionCurve";

/** The drops belong to the video as it was when the graph was read: any change to the pieces makes them wrong. */
export const cutPrint = (p: VideoProject) =>
  `${p.id}|${p.clips.map((c) => `${c.id}:${c.inPoint.toFixed(2)}-${c.outPoint.toFixed(2)}x${c.speed}:${c.transition.type}:${c.transition.duration}`).join(",")}`;

interface DropOff {
  open: boolean;
  drops: Drop[];
  print: string;
  show: () => void;
  hide: () => void;
  keep: (drops: Drop[], print: string) => void;
}

/** "Viewer drop-off": kept while the app is open, not saved with the project. */
export const useDropOff = create<DropOff>((set) => ({
  open: false,
  drops: [],
  print: "",
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
  keep: (drops, print) => set({ drops, print }),
}));
