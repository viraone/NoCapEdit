import { create } from "zustand";
import type { ChatTurn } from "@/lib/chat/chatBridge";
import { askChat } from "@/lib/chat/chatBridge";
import type { VideoProject } from "@/lib/models/project";
import { reelFacts } from "@/lib/chat/reelFacts";
import { splitReply } from "@/lib/chat/splitReply";
import { splitSchedule } from "@/lib/chat/splitSchedule";
import { historyTurns } from "@/lib/chat/chatHistory";
import { planChanges, videoPrint } from "@/lib/chat/planChanges";
import type { PlannedChange } from "@/lib/chat/changeTypes";
import { usePromise } from "@/lib/coach/promiseStore";
import { openingKey, promiseFacts } from "@/lib/coach/promise";
import { useResults } from "@/lib/coach/resultsStore";
import { openingPatternFacts } from "@/lib/coach/openingPattern";
import { laughsFor, laughFacts, laughterFor } from "@/lib/chat/chatLaughs";
import { hookFacts } from "@/lib/coach/hookFacts";
import { useCoach } from "@/lib/coach/coachStore";
import { coachPrint } from "@/lib/coach/banner";

export interface Proposal {
  changes: PlannedChange[];
  refused: string[];
  basis: string;
  after?: string;
}

export interface ChatMessage extends ChatTurn {
  id: number;
  by?: string;
  proposal?: Proposal;
  schedule?: { raw: Record<string, unknown> };
  raw?: unknown[];
}

interface ReelChatState {
  open: boolean;
  composerOpen: boolean;
  threads: Record<string, ChatMessage[]>;
  busy: Record<string, boolean>;
  error: Record<string, string>;
  prefill: { text: string; n: number } | null;
  setOpen: (open: boolean) => void;
  setComposerOpen: (open: boolean) => void;
  toggleComposer: () => void;
  askAbout: (text: string) => void;
  send: (projectId: string, text: string, project: VideoProject) => Promise<void>;
  markApplied: (projectId: string, messageId: number, after: string) => void;
  dismissProposal: (projectId: string, messageId: number) => void;
  clear: (projectId: string) => void;
}

let nextId = 1;

export const useReelChat = create<ReelChatState>((set, get) => ({
  open: false,
  composerOpen: false,
  threads: {},
  busy: {},
  error: {},
  prefill: null,

  setOpen(open: boolean) {
    set({ open });
  },

  setComposerOpen(open: boolean) {
    set({ composerOpen: open });
  },

  toggleComposer() {
    set((s) => ({ composerOpen: !s.composerOpen }));
  },

  askAbout(text: string) {
    set((s) => ({ prefill: { text, n: (s.prefill?.n ?? 0) + 1 }, composerOpen: true }));
  },

  async send(projectId: string, text: string, project: VideoProject): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (get().busy[projectId]) return;

    const youMsg: ChatMessage = { id: nextId++, role: "you", text: trimmed };
    const thread = [...(get().threads[projectId] ?? []), youMsg];

    set((s) => ({
      threads: { ...s.threads, [projectId]: thread },
      busy: { ...s.busy, [projectId]: true },
      error: { ...s.error, [projectId]: "" },
    }));

    const saved = usePromise.getState().byProject[project.id];
    let facts = reelFacts(project) + promiseFacts(saved?.promise, !!saved?.openingKey && saved.openingKey === openingKey(project));
    try {
      if (!useResults.getState().loaded) await useResults.getState().load();
      const pattern = openingPatternFacts(useResults.getState().posts);
      if (pattern) facts += "\n" + pattern;
    } catch {
      // ignore
    }
    const laughs = await laughsFor(project, trimmed);
    facts += laughFacts(laughs);
    
    const coach = useCoach.getState();
    let hookReport: { verdict: import("@/lib/coach/hookVerdict").HookVerdict; measures: import("@/lib/coach/hookMeasures").HookMeasures } | "stale" | null = null;
    if (coach.projectId === project.id && coach.verdict && coach.measures) {
      if (coach.print === coachPrint(project)) {
        hookReport = { verdict: coach.verdict, measures: coach.measures };
      } else {
        hookReport = "stale";
      }
    }
    facts += hookFacts(hookReport);

    const turns: ChatTurn[] = historyTurns(thread);

    try {
      const answer = await askChat({ facts, turns });
      const { text: replyText, raw, broken } = splitReply(answer.reply);
      let proposal: Proposal | undefined;
      if (raw.length > 0) {
        const plan = planChanges(project, raw, { promise: saved?.promise, laughs, laughter: laughterFor(project) });
        proposal = { ...plan, basis: videoPrint(project) };
      } else if (broken) {
        proposal = { changes: [], refused: ["Its suggested change could not be read. Ask again."], basis: videoPrint(project) };
      }
      const { text: schedText, raw: schedRaw, broken: schedBroken } = splitSchedule(replyText);
      let finalText = schedText;
      if (schedBroken) {
        finalText += (finalText ? " " : "") + "(The scheduling details could not be read. Ask again.)";
      }
      if (!finalText) {
        finalText = schedRaw ? "Here is what I prepared for the Schedule form." : "Here is what I suggest:";
      }
      const aiMsg: ChatMessage = {
        id: nextId++,
        role: "ai",
        text: finalText,
        by: answer.by,
        proposal,
        schedule: schedRaw ? { raw: schedRaw } : undefined,
        raw: raw.length > 0 ? raw : undefined,
      };
      set((s) => ({
        threads: { ...s.threads, [projectId]: [...(s.threads[projectId] ?? []), aiMsg] },
        busy: { ...s.busy, [projectId]: false },
      }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set((s) => {
        const current = s.threads[projectId] ?? [];
        const withoutYou = current.filter((m) => m.id !== youMsg.id);
        return {
          threads: { ...s.threads, [projectId]: withoutYou },
          busy: { ...s.busy, [projectId]: false },
          error: { ...s.error, [projectId]: msg },
        };
      });
    }
  },

  markApplied(projectId: string, messageId: number, after: string) {
    set((s) => ({
      threads: {
        ...s.threads,
        [projectId]: (s.threads[projectId] ?? []).map((m) => {
          if (m.id !== messageId) return m;
          const proposal = m.proposal ?? { changes: [], refused: [], basis: "" };
          return { ...m, proposal: { ...proposal, after } };
        }),
      },
    }));
  },

  dismissProposal(projectId: string, messageId: number) {
    set((s) => ({
      threads: {
        ...s.threads,
        [projectId]: (s.threads[projectId] ?? []).map((m) => {
          if (m.id !== messageId) return m;
          const copy = { ...m };
          delete copy.proposal;
          return copy;
        }),
      },
    }));
  },

  clear(projectId: string) {
    if (get().busy[projectId]) return;
    set((s) => ({
      threads: { ...s.threads, [projectId]: [] },
      error: { ...s.error, [projectId]: "" },
    }));
  },
}));
