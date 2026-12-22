import { createTextOverlay, type VideoProject, type TextOverlay } from "@/lib/models/project";
import { isCleanTitle } from "@/lib/recap/clipTitles";
import { isTikTok } from "@/lib/coach/audience";
import { applyDefaultTitleStyle } from "@/lib/coach/titleEdit";

export const BANNER_ID = "coach-banner";

export function coachPrint(project: VideoProject): string {
  const parts: unknown[] = [
    project.formatId,
    project.clips,
    project.overlays,
    project.cues,
    project.music,
    project.subtitleStyle,
    project.captions,
  ];
  // The coach in use is part of the print, so a report made by one coach is never shown by the other.
  if (isTikTok(project)) parts.push("tiktok");
  return JSON.stringify(parts);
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

export type BannerSpot = "chest" | "top";

export function bannerLines(text: string): string {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed.length <= 18 || !trimmed.includes(" ")) {
    return trimmed;
  }
  const words = trimmed.split(" ");
  let bestIndex = 0;
  let bestMaxLen = Infinity;
  for (let i = 0; i < words.length - 1; i++) {
    const line1 = words.slice(0, i + 1).join(" ");
    const line2 = words.slice(i + 1).join(" ");
    const maxLen = Math.max(line1.length, line2.length);
    if (maxLen < bestMaxLen) {
      bestMaxLen = maxLen;
      bestIndex = i;
    }
  }
  const line1 = words.slice(0, bestIndex + 1).join(" ");
  const line2 = words.slice(bestIndex + 1).join(" ");
  return `${line1}\n${line2}`;
}

export function putBanner(
  draft: VideoProject,
  text: string,
  whole: boolean,
  duration: number,
  spot: BannerSpot = "chest"
): void {
  draft.overlays = draft.overlays.filter((o) => !o.id.startsWith(BANNER_ID));
  const overlay = createTextOverlay("title", 0, bannerEnd(duration, whole));
  overlay.text = bannerLines(text);
  overlay.id = BANNER_ID + "-" + overlay.id;
  applyDefaultTitleStyle(overlay);
  overlay.fontSize = 0.038;
  overlay.maxWidth = isTikTok(draft) ? 0.65 : 0.82;
  overlay.y = spot === "chest" ? 0.32 : 0.19;
  draft.overlays.push(overlay);
}

export function currentBanner(
  project: VideoProject
): { text: string; whole: boolean; spot: BannerSpot | null } | null {
  const overlay = project.overlays.find(
    (o): o is TextOverlay => o.kind === "text" && o.id.startsWith(BANNER_ID)
  );
  if (!overlay) return null;
  let spot: BannerSpot | null = null;
  if (overlay.variant === "title") {
    if (overlay.y === 0.32) spot = "chest";
    else if (overlay.y === 0.19) spot = "top";
  }
  return {
    text: overlay.text.replace(/\n/g, " "),
    whole: overlay.end > 5.05,
    spot,
  };
}
