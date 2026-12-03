import { createTextOverlay, type VideoProject, type TextOverlay } from "@/lib/models/project";
import { isCleanTitle } from "@/lib/recap/clipTitles";

export const BANNER_ID = "coach-banner";

export function coachPrint(project: VideoProject): string {
  return JSON.stringify([
    project.formatId,
    project.clips,
    project.overlays,
    project.cues,
    project.music,
    project.subtitleStyle,
    project.captions,
  ]);
}

export function bannerProblem(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return "The banner has no words.";
  if (trimmed.length > 40) return "The banner is too long.";
  if (!/^[ -~]+$/.test(trimmed)) return "Use plain keyboard characters only.";
  if (!isCleanTitle(trimmed)) return "Keep the banner clean.";
  return null;
}

export function bannerEnd(duration: number, whole: boolean): number {
  return whole ? duration : Math.min(5, duration);
}

export function putBanner(draft: VideoProject, text: string, whole: boolean, duration: number): void {
  draft.overlays = draft.overlays.filter((o) => !o.id.startsWith(BANNER_ID));
  const overlay = createTextOverlay("banner", 0, bannerEnd(duration, whole));
  overlay.text = text.trim();
  overlay.id = BANNER_ID + "-" + overlay.id;
  overlay.y = 0.22;
  overlay.fontSize = 0.034;
  overlay.maxWidth = 0.82;
  overlay.bold = true;
  draft.overlays.push(overlay);
}

export function currentBanner(project: VideoProject): { text: string; whole: boolean } | null {
  const overlay = project.overlays.find(
    (o): o is TextOverlay => o.kind === "text" && o.id.startsWith(BANNER_ID)
  );
  if (!overlay) return null;
  return {
    text: overlay.text,
    whole: overlay.end > 5.05,
  };
}
