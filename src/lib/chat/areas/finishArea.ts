import { type VideoProject } from "@/lib/models/project";
import { type AreaResult, NOT_POSSIBLE } from "@/lib/chat/areas/shared";

export const FINISH_TYPES: readonly string[] = ["save_version", "export_video", "open"];
export const FINISH_ACTIONS: readonly string[] = ["save_version", "export_video", "open"];

export type OpenTarget =
  | "clips"
  | "trim"
  | "subtitles"
  | "transcript"
  | "style"
  | "text"
  | "picture"
  | "music"
  | "reels"
  | "tiktok"
  | "recap"
  | "post"
  | "reframe"
  | "export"
  | "instagram"
  | "schedule";

export type FinishChange =
  | { type: "save_version"; summary: string; name: string }
  | { type: "export_video"; summary: string }
  | { type: "open"; summary: string; what: OpenTarget };

const OPEN_TABLE: Record<string, { target: OpenTarget; label: string }> = {
  clips: { target: "clips", label: "the Clips tool" },
  trim: { target: "trim", label: "the Trim tool" },
  captions: { target: "subtitles", label: "the Captions tool" },
  subtitles: { target: "subtitles", label: "the Captions tool" },
  transcript: { target: "transcript", label: "the Transcript" },
  style: { target: "style", label: "the Style tool" },
  text: { target: "text", label: "the Text tool" },
  pictures: { target: "picture", label: "the Picture tool" },
  picture: { target: "picture", label: "the Picture tool" },
  music: { target: "music", label: "the Music tool" },
  reels: { target: "reels", label: "the Reels tool" },
  tiktok: { target: "tiktok", label: "the TikTok tool" },
  recap: { target: "recap", label: "the Recap tool" },
  post: { target: "post", label: "the Post tool" },
  reframe: { target: "reframe", label: "the Reframe tool" },
  export: { target: "export", label: "the Export tool" },
  instagram: { target: "instagram", label: "the Instagram tool" },
  schedule: { target: "schedule", label: "the Schedule window" },
};

export function planFinish(project: VideoProject, e: Record<string, unknown>): AreaResult<FinishChange> {
  const type = e.type;
  if (typeof type !== "string" || !FINISH_TYPES.includes(type)) {
    return null;
  }

  if (type === "save_version") {
    const raw = typeof e.name === "string" ? e.name.trim().slice(0, 40) : "";
    const name = raw.length > 0 ? raw : "Saved from chat";
    return {
      change: {
        type: "save_version",
        summary: `Save a version called "${name}"`,
        name,
      },
    };
  }

  if (type === "export_video") {
    if (project.clips.length === 0) {
      return { refused: "There is no video to export yet." };
    }
    return {
      change: {
        type: "export_video",
        summary: "Export the video",
      },
    };
  }

  if (typeof e.what !== "string") {
    return { refused: NOT_POSSIBLE };
  }
  const word = e.what.toLowerCase().trim();
  const entry = OPEN_TABLE[word];
  if (!entry) {
    return { refused: NOT_POSSIBLE };
  }
  return {
    change: {
      type: "open",
      summary: `Open ${entry.label}`,
      what: entry.target,
    },
  };
}

export function applyFinish(draft: VideoProject, change: FinishChange): boolean {
  void draft;
  void change;
  return false;
}
