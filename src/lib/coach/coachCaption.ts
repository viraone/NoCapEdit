import { create } from "zustand";
import { useReelChat } from "@/lib/chat/chatStore";

export const useCoachCaption = create<{ cueId: string | null; edit(id: string): void; close(): void }>((set) => ({
  cueId: null,
  edit(id: string) {
    set({ cueId: id });
  },
  close() {
    set({ cueId: null });
  },
}));

export function editCaptionInCoach(id: string): boolean {
  if (useReelChat.getState().open) {
    useCoachCaption.getState().edit(id);
    return true;
  }
  return false;
}
