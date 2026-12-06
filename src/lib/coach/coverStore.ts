import { create } from "zustand";
import { useEditor } from "@/store/editorStore";
import { coachPrint } from "@/lib/coach/banner";
import { videoLength } from "@/lib/coach/projectInput";
import { reelFacts } from "@/lib/chat/reelFacts";
import {
  clampCoverSize,
  coverProject,
  coverTimes,
  loadCoverFont,
  loadCoverStyle,
  saveCoverFont,
  saveCoverStyle,
  type CoverFont,
  type CoverPos,
  type CoverSpot,
  type CoverStyle,
} from "@/lib/coach/coverArt";
import { grabFrames, type Still } from "@/lib/coach/grabFrames";
import { askCoverPick } from "@/lib/chat/chatBridge";

interface CoverState {
  projectId: string | null;
  print: string;
  status: "idle" | "grabbing" | "asking" | "done" | "error";
  stills: Still[];
  pick: number;
  best: number | null;
  title: string;
  titles: string[];
  why: string;
  watermarks: string | null;
  aiBy: string | null;
  aiNote: string | null;
  error: string | null;
  spot: CoverSpot;
  style: CoverStyle;
  font: CoverFont;
  pos: CoverPos | null;
  size: number;
  run(): Promise<void>;
  setPick(i: number): void;
  setTitle(t: string): void;
  setSpot(s: CoverSpot): void;
  setStyle(s: CoverStyle): void;
  setFont(f: CoverFont): void;
  setPos(p: CoverPos | null): void;
  setSize(n: number): void;
}

let runCounter = 0;

export const useCover = create<CoverState>((set, get) => ({
  projectId: null,
  print: "",
  status: "idle",
  stills: [],
  pick: 0,
  best: null,
  title: "",
  titles: [],
  why: "",
  watermarks: null,
  aiBy: null,
  aiNote: null,
  error: null,
  spot: "low",
  style: loadCoverStyle(),
  font: loadCoverFont(),
  pos: null,
  size: 1,

  async run(): Promise<void> {
    const editor = useEditor.getState();
    const project = editor.project;
    if (!project || project.clips.length === 0) return;
    const projectId = project.id;
    if (get().projectId === projectId && (get().status === "grabbing" || get().status === "asking")) return;

    const runId = ++runCounter;
    const assetUrls = editor.assetUrls;
    const print = coachPrint(project);

    set({
      projectId,
      print,
      status: "grabbing",
      stills: [],
      pick: 0,
      best: null,
      title: "",
      titles: [],
      why: "",
      watermarks: null,
      aiBy: null,
      aiNote: null,
      error: null,
      spot: "low",
      pos: null,
      size: 1,
    });

    const checkAlive = (): boolean => {
      if (runId !== runCounter) return false;
      if (useEditor.getState().project?.id !== projectId) {
        set({ status: "idle", projectId: null });
        return false;
      }
      return true;
    };

    try {
      const duration = videoLength(project);
      const times = coverTimes(duration);
      const stills = await grabFrames(coverProject(project), assetUrls, times);
      if (!checkAlive()) return;

      if (stills.length === 0) {
        set({ status: "error", error: "No picture could be taken from the video." });
        return;
      }

      const middle = Math.floor(stills.length / 2);
      set({ stills, status: "asking", pick: middle });

      const facts = reelFacts(project);
      const answer = await askCoverPick({ facts, frames: stills });
      if (!checkAlive()) return;

      if (answer.ok) {
        set({
          pick: answer.reply.best,
          best: answer.reply.best,
          title: answer.reply.titles[0] ?? "",
          titles: answer.reply.titles,
          why: answer.reply.why,
          watermarks: answer.reply.watermarks,
          aiBy: answer.by,
        });
      } else {
        set({
          best: null,
          aiNote: answer.why,
          watermarks: null,
          titles: [],
          title: "",
        });
      }

      if (!checkAlive()) return;
      set({ status: "done" });
    } catch {
      if (!checkAlive()) return;
      set({ status: "error", error: "The cover could not be made." });
    }
  },

  setPick(i: number): void {
    set({ pick: i });
  },

  setTitle(t: string): void {
    set({ title: t.slice(0, 32) });
  },

  setSpot(s: CoverSpot): void {
    set({ spot: s, pos: null });
  },

  setStyle(s: CoverStyle): void {
    set({ style: s });
    saveCoverStyle(s);
  },

  setFont(f: CoverFont): void {
    set({ font: f });
    saveCoverFont(f);
  },

  setPos(p: CoverPos | null): void {
    set({ pos: p });
  },

  setSize(n: number): void {
    set({ size: clampCoverSize(n) });
  },
}));
