import { create } from "zustand";
import type { ChatTurn } from "@/lib/chat/chatBridge";
import { askChat } from "@/lib/chat/chatBridge";

export interface ChatMessage extends ChatTurn {
  id: number;
  by?: "Mac Studio" | "DeepSeek";
}

interface ReelChatState {
  open: boolean;
  threads: Record<string, ChatMessage[]>;
  busy: Record<string, boolean>;
  error: Record<string, string>;
  setOpen: (open: boolean) => void;
  send: (projectId: string, text: string, facts: string) => Promise<void>;
  clear: (projectId: string) => void;
}

let nextId = 1;

export const useReelChat = create<ReelChatState>((set, get) => ({
  open: false,
  threads: {},
  busy: {},
  error: {},

  setOpen(open: boolean) {
    set({ open });
  },

  async send(projectId: string, text: string, facts: string): Promise<void> {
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

    const turns: ChatTurn[] = thread.slice(-12).map((m) => ({
      role: m.role,
      text: m.text.slice(0, 8000),
    }));

    try {
      const answer = await askChat({ facts, turns });
      const aiMsg: ChatMessage = { id: nextId++, role: "ai", text: answer.reply, by: answer.by };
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

  clear(projectId: string) {
    if (get().busy[projectId]) return;
    set((s) => ({
      threads: { ...s.threads, [projectId]: [] },
      error: { ...s.error, [projectId]: "" },
    }));
  },
}));
