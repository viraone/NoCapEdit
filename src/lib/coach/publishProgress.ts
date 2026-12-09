import { create } from "zustand";

export type PublishStepKey = "cover" | "words" | "check" | "send";

export const PUBLISH_STEPS: { key: PublishStepKey; label: string }[] = [
  { key: "cover", label: "Cover" },
  { key: "words", label: "Post words" },
  { key: "check", label: "Ready check" },
  { key: "send", label: "Send" },
];

export function nextPublishStep(key: PublishStepKey): PublishStepKey | null {
  const index = PUBLISH_STEPS.findIndex((step) => step.key === key);
  if (index === -1 || index === PUBLISH_STEPS.length - 1) return null;
  return PUBLISH_STEPS[index + 1].key;
}

export function publishStates(
  flags: { cover: boolean; words: boolean; check: boolean; send: boolean },
  active: PublishStepKey,
): { key: PublishStepKey; label: string; number: number; done: boolean; active: boolean }[] {
  return PUBLISH_STEPS.map((step, i) => ({
    key: step.key,
    label: step.label,
    number: i + 1,
    done: flags[step.key],
    active: step.key === active,
  }));
}

export function nextLabel(key: PublishStepKey): string | null {
  const next = nextPublishStep(key);
  if (!next) return null;
  const step = PUBLISH_STEPS.find((s) => s.key === next);
  return step ? `Next: ${step.label}` : null;
}

interface PublishProgressState {
  coverSaved: Record<string, boolean>;
  markCoverSaved: (projectId: string) => void;
  clearCover: (projectId: string) => void;
  exportRequested: boolean;
  reelWanted: boolean;
  requestSend: () => void;
  takeExportRequest: () => boolean;
  takeReelWanted: () => boolean;
}

export const usePublishProgress = create<PublishProgressState>((set, get) => ({
  coverSaved: {},
  exportRequested: false,
  reelWanted: false,

  markCoverSaved(projectId: string): void {
    set({ coverSaved: { ...get().coverSaved, [projectId]: true } });
  },

  clearCover(projectId: string): void {
    const next = { ...get().coverSaved };
    delete next[projectId];
    set({ coverSaved: next });
  },

  requestSend(): void {
    set({ exportRequested: true, reelWanted: true });
  },

  takeExportRequest(): boolean {
    const value = get().exportRequested;
    set({ exportRequested: false });
    return value;
  },

  takeReelWanted(): boolean {
    const value = get().reelWanted;
    set({ reelWanted: false });
    return value;
  },
}));
