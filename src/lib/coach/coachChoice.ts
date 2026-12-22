import { create } from "zustand";
import { chooseCoach, coachChoices, type CoachKind } from "@/lib/coach/audience";

interface CoachChoiceState {
  choices: Record<string, CoachKind>;
  choose(projectId: string, kind: CoachKind): void;
}

/** Keeps the screen in step with the pick saved by the top bar's coach switch. */
export const useCoachChoice = create<CoachChoiceState>((set) => ({
  choices: coachChoices(),
  choose(projectId, kind) {
    chooseCoach(projectId, kind);
    set({ choices: coachChoices() });
  },
}));
