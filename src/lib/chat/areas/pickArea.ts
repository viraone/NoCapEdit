import { type VideoProject } from "@/lib/models/project";
import { type AreaResult } from "@/lib/chat/areas/shared";
import { useCoachPick } from "@/lib/coach/pickForChat";
import { usePickAsk, findOpening } from "@/lib/coach/pickAsk";
import { brokenRules } from "@/lib/coach/ruleCheck";

export const PICK_TYPES: readonly string[] = ["pick_opening"];
export const PICK_ACTIONS: readonly string[] = ["pick_opening"];
export type PickChange = { type: "pick_opening"; summary: string; start: number; end: number; words: string };

function clock(t: number): string {
  const total = Math.floor(t);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function planPick(project: VideoProject, e: Record<string, unknown>): AreaResult<PickChange> {
  if (e.type !== "pick_opening") {
    return null;
  }

  const pick = useCoachPick.getState().picks[project.id];
  if (!pick || pick.pieces.length === 0) {
    return { refused: 'The coach has no pick on its card yet. Press "Let the AI pick the best part" in the TikTok coach first.' };
  }

  const found = findOpening(usePickAsk.getState().lines[project.id] ?? [], { at: e.at, to: e.to, words: e.words });
  if ("refused" in found) {
    return { refused: found.refused };
  }

  const hook = pick.pieces.find((p) => p.label === "Hook");
  if (hook && Math.abs(hook.start - found.start) < 0.5 && Math.abs(hook.end - found.end) < 0.5) {
    return { refused: "That line is already the Opening of the pick." };
  }

  const seconds = found.end - found.start;
  const shown = found.words.length > 90 ? found.words.slice(0, 90) + "…" : found.words;
  let summary = `Open the coach's pick on "${shown}" (from ${clock(found.start)}, ${Math.round(seconds)} s). Only the pick card changes: nothing in your video is cut until you press Use these pieces.`;
  const broken = brokenRules({ words: found.words, seconds, label: "Hook" });
  if (broken.length > 0) {
    summary += ` Heads up, this line breaks a rule: ${broken.map((b) => b.here).join(" ")}`;
  }

  return {
    change: {
      type: "pick_opening",
      summary,
      start: found.start,
      end: found.end,
      words: found.words,
    },
  };
}

export function applyPick(draft: VideoProject, change: PickChange): boolean {
  void draft;
  void change;
  return false;
}
