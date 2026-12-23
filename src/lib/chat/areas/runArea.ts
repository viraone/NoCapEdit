import { type VideoProject } from "@/lib/models/project";
import { type AreaResult, NOT_POSSIBLE } from "@/lib/chat/areas/shared";

export const RUN_TYPES: readonly string[] = ["run_tool", "stop_jobs", "undo_last"];
export const RUN_ACTIONS: readonly string[] = ["run_tool", "stop_jobs", "undo_last"];
export type RunTarget = "reels" | "moments" | "trailer" | "report";
export type RunChange =
  | { type: "run_tool"; summary: string; what: RunTarget }
  | { type: "stop_jobs"; summary: string }
  | { type: "undo_last"; summary: string };

const RUN_TABLE: Record<string, { what: RunTarget; summary: string }> = {
  reels: { what: "reels", summary: "Make reels from this video" },
  moments: { what: "moments", summary: "Find the best moments for the recap" },
  laughs: { what: "moments", summary: "Find the best moments for the recap" },
  trailer: { what: "trailer", summary: "Make the recap trailer" },
  report: { what: "report", summary: "Run the Hook Report" },
  "hook report": { what: "report", summary: "Run the Hook Report" },
};

export function planRun(project: VideoProject, e: Record<string, unknown>): AreaResult<RunChange> {
  if (!RUN_TYPES.includes(e.type as string)) {
    return null;
  }

  if (e.type === "run_tool") {
    if (project.clips.length === 0) {
      return { refused: "There is no video yet." };
    }

    const raw = e.what;
    if (typeof raw !== "string") {
      return { refused: NOT_POSSIBLE };
    }

    const key = raw.toLowerCase().trim();
    const entry = RUN_TABLE[key];
    if (!entry) {
      return { refused: NOT_POSSIBLE };
    }

    return {
      change: {
        type: "run_tool",
        summary: entry.summary,
        what: entry.what,
      },
    };
  }

  if (e.type === "stop_jobs") {
    return {
      change: {
        type: "stop_jobs",
        summary: "Stop what is running",
      },
    };
  }

  return {
    change: {
      type: "undo_last",
      summary: "Undo the last change",
    },
  };
}

export function applyRun(draft: VideoProject, change: RunChange): boolean {
  void draft;
  void change;
  return false;
}
