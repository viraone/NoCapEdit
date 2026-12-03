import { create } from "zustand";
import { useEditor } from "@/store/editorStore";
import { coachPrint } from "@/lib/coach/banner";
import { reelFacts } from "@/lib/chat/reelFacts";
import { askPostPackage } from "@/lib/chat/chatBridge";
import { loadRecap } from "@/lib/recap/recapNames";
import { cleanHandle, rememberHandle, savedHandles, stripMentions, tagRows, type TagRow } from "@/lib/coach/tagging";

interface PackageState {
  projectId: string | null;
  print: string;
  status: "idle" | "asking" | "done";
  written: boolean;
  caption: string;
  hashtags: string;
  comment: string;
  sendReason: string;
  by: string | null;
  note: string | null;
  rows: TagRow[];
  open(projectId: string): void;
  run(): Promise<void>;
  set(field: "caption" | "hashtags" | "comment", value: string): void;
  setHandle(index: number, handle: string): void;
  setConfirmed(index: number, confirmed: boolean): void;
  addComic(name: string): void;
}

let runCounter = 0;

export const usePackage = create<PackageState>((set, get) => ({
  projectId: null,
  print: "",
  status: "idle",
  written: false,
  caption: "",
  hashtags: "",
  comment: "",
  sendReason: "",
  by: null,
  note: null,
  rows: [],

  open(projectId: string): void {
    if (get().projectId === projectId) return;
    ++runCounter;
    const saved = savedHandles();
    const names = [...Object.values(loadRecap(projectId).names), ...Object.keys(saved)];
    set({
      projectId,
      print: "",
      status: "idle",
      written: false,
      caption: "",
      hashtags: "",
      comment: "",
      sendReason: "",
      by: null,
      note: null,
      rows: tagRows(names, saved),
    });
  },

  async run(): Promise<void> {
    const editor = useEditor.getState();
    const project = editor.project;
    if (!project || project.clips.length === 0) return;
    const projectId = project.id;
    get().open(projectId);

    const runId = ++runCounter;
    const print = coachPrint(project);
    set({ print, status: "asking" });

    const answer = await askPostPackage({ facts: reelFacts(project) });
    if (runId !== runCounter) return;
    if (useEditor.getState().project?.id !== projectId) {
      if (get().projectId === projectId) set({ status: "idle" });
      return;
    }

    if (answer.ok) {
      set({
        caption: stripMentions(answer.reply.caption),
        hashtags: stripMentions(answer.reply.hashtags.join(" ")),
        comment: stripMentions(answer.reply.firstComment),
        sendReason: stripMentions(answer.reply.sendReason),
        by: answer.by,
        written: true,
        note: null,
      });
    } else {
      set({ note: answer.why });
    }

    set({ status: "done" });
  },

  set(field: "caption" | "hashtags" | "comment", value: string): void {
    set({ [field]: value } as Pick<PackageState, typeof field>);
  },

  setHandle(index: number, handle: string): void {
    const rows = get().rows.map((r, i) => (i === index ? { ...r, handle, confirmed: false } : r));
    set({ rows });
  },

  setConfirmed(index: number, confirmed: boolean): void {
    const row = get().rows[index];
    if (!row) return;
    if (confirmed && cleanHandle(row.handle) === null) return;
    if (confirmed) rememberHandle(row.name, row.handle);
    const rows = get().rows.map((r, i) => (i === index ? { ...r, confirmed } : r));
    set({ rows });
  },

  addComic(name: string): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (get().rows.some((r) => r.name.toLowerCase() === trimmed.toLowerCase())) return;
    const saved = savedHandles();
    const handle = saved[trimmed.toLowerCase()] ?? "";
    set({ rows: [...get().rows, { name: trimmed, handle, confirmed: false }] });
  },
}));
