export type CoachStep = "hook" | "video" | "openings" | "publish" | "learn";
export type CoachStage = "improve" | "publish" | "learn";
export type ImproveTab = "hook" | "video" | "openings";

/** The chips in order. A TikTok project has no Learn chip. */
export function coachSteps(tiktok: boolean): { id: CoachStep; label: string }[] {
  const steps: { id: CoachStep; label: string }[] = [
    { id: "hook", label: "Hook" },
    { id: "video", label: "Video" },
    { id: "openings", label: "Openings" },
    { id: "publish", label: "Publish" },
  ];
  if (!tiktok) {
    steps.push({ id: "learn", label: "Learn" });
  }
  return steps;
}

/** Which chip is lit. None while the cards are folded away. */
export function litStep(o: {
  collapsed: boolean;
  stage: CoachStage;
  improveTab: ImproveTab;
}): CoachStep | null {
  if (o.collapsed) {
    return null;
  }
  if (o.stage === "improve") {
    return o.improveTab;
  }
  if (o.stage === "publish") {
    return "publish";
  }
  return "learn";
}

/** What pressing a chip does: pressing the lit chip folds the cards away; any other chip opens that step. */
export function pressStep(
  lit: CoachStep | null,
  pressed: CoachStep
): { collapsed: boolean; stage?: CoachStage; improveTab?: ImproveTab } {
  if (lit === pressed) {
    return { collapsed: true };
  }
  if (pressed === "publish") {
    return { collapsed: false, stage: "publish" };
  }
  if (pressed === "learn") {
    return { collapsed: false, stage: "learn" };
  }
  return { collapsed: false, stage: "improve", improveTab: pressed };
}

/** How the panel starts: opened just to chat (quiet) -> folded; opened as the coach -> Hook showing. */
export function startCollapsed(quiet: boolean): boolean {
  return quiet;
}

/** Which chips carry the green "done" tick. Hook, Video and Openings share one report; Publish is done when its three preparing steps are, or when a TikTok project has been posted; Learn never is. */
export function doneSteps(o: { reportReady: boolean; cover: boolean; words: boolean; check: boolean; tiktok?: boolean; posted?: boolean }): CoachStep[] {
  const result: CoachStep[] = [];
  if (o.reportReady) {
    result.push("hook");
    result.push("video");
    result.push("openings");
  }
  if (o.tiktok) {
    if (o.posted) {
      result.push("publish");
    }
  } else if (o.cover && o.words && o.check) {
    result.push("publish");
  }
  return result;
}
