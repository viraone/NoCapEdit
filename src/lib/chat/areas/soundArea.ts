import type { VideoProject } from "@/lib/models/project";
import { type AreaResult, NOT_POSSIBLE, pieceOf } from "@/lib/chat/areas/shared";

export const SOUND_TYPES: readonly string[] = [
  "sound_setting",
  "piece_volume",
  "music_fade",
  "music_duck",
  "music_start",
  "remove_music",
  "clean_noise",
  "original_sound",
];
export const SOUND_ACTIONS: readonly string[] = ["clean_noise", "original_sound"];

export type SoundChange =
  | { type: "sound_setting"; summary: string; clipIds: string[]; fx: "none" | "voice" | "podcast" | "loud" | "music" }
  | { type: "piece_volume"; summary: string; clipIds: string[]; volume: number }
  | { type: "music_fade"; summary: string; fadeIn: number | null; fadeOut: number | null }
  | { type: "music_duck"; summary: string; on: boolean }
  | { type: "music_start"; summary: string; seconds: number }
  | { type: "remove_music"; summary: string }
  | { type: "clean_noise"; summary: string; clipIds: string[] }
  | { type: "original_sound"; summary: string; clipIds: string[] };

export function planSound(project: VideoProject, e: Record<string, unknown>): AreaResult<SoundChange> {
  if (!SOUND_TYPES.includes(String(e.type))) {
    return null;
  }

  const resolveTargets = (): { refused: string } | { clips: VideoProject["clips"] } => {
    let targets: VideoProject["clips"];
    if (e.piece !== undefined) {
      const clip = pieceOf(project, e.piece);
      if (!clip) {
        return { refused: NOT_POSSIBLE };
      }
      targets = [clip];
    } else {
      targets = project.clips;
    }
    targets = targets.filter((clip) => clip.hasAudio);
    if (targets.length === 0) {
      return { refused: "No clip has sound." };
    }
    return { clips: targets };
  };

  const targetLabel = (count: number): string => {
    if (e.piece !== undefined) {
      return `piece ${String(e.piece)}`;
    }
    return `${count} clip${count === 1 ? "" : "s"}`;
  };

  if (e.type === "sound_setting") {
    const setting = e.setting;
    let fx: "none" | "voice" | "podcast" | "loud" | "music";
    let name: string;
    if (setting === "off") {
      fx = "none";
      name = "Off";
    } else if (setting === "voice") {
      fx = "voice";
      name = "Voice";
    } else if (setting === "podcast") {
      fx = "podcast";
      name = "Podcast";
    } else if (setting === "loud") {
      fx = "loud";
      name = "Loud";
    } else if (setting === "music") {
      fx = "music";
      name = "Music";
    } else {
      return { refused: NOT_POSSIBLE };
    }

    const resolved = resolveTargets();
    if ("refused" in resolved) {
      return { refused: resolved.refused };
    }
    let targets = resolved.clips;
    targets = targets.filter((clip) => (clip.audioFx ?? "none") !== fx);
    if (targets.length === 0) {
      return { refused: "The sound is already set that way." };
    }
    const clipIds = targets.map((c) => c.id);
    const summary = `Sound setting ${name} on ${targetLabel(targets.length)}`;
    return { change: { type: "sound_setting", summary, clipIds, fx } };
  }

  if (e.type === "piece_volume") {
    const percent = e.percent;
    if (typeof percent !== "number" || percent < 0 || percent > 200) {
      return { refused: "Volume can be from 0 to 200 percent." };
    }
    const volume = percent / 100;

    const resolved = resolveTargets();
    if ("refused" in resolved) {
      return { refused: resolved.refused };
    }
    let targets = resolved.clips;
    targets = targets.filter((clip) => Math.abs(clip.volume - volume) >= 0.005);
    if (targets.length === 0) {
      return { refused: "That is already the volume." };
    }
    const clipIds = targets.map((c) => c.id);
    let summary: string;
    if (e.piece === undefined) {
      if (percent === 0) {
        summary = "Mute the video's own sound (every clip)";
      } else {
        summary = `Video's own sound at ${percent}% (every clip)`;
      }
    } else {
      summary = `Sound of ${targetLabel(targets.length)} at ${percent}%`;
    }
    return { change: { type: "piece_volume", summary, clipIds, volume } };
  }

  if (e.type === "music_fade") {
    if (!project.music) {
      return { refused: "There is no music." };
    }
    const inGiven = e.in !== undefined;
    const outGiven = e.out !== undefined;
    if (!inGiven && !outGiven) {
      return { refused: NOT_POSSIBLE };
    }
    let fadeIn: number | null = null;
    let fadeOut: number | null = null;
    if (inGiven) {
      if (typeof e.in !== "number" || e.in < 0 || e.in > 10) {
        return { refused: "A music fade can be from 0 to 10 seconds." };
      }
      fadeIn = e.in;
    }
    if (outGiven) {
      if (typeof e.out !== "number" || e.out < 0 || e.out > 10) {
        return { refused: "A music fade can be from 0 to 10 seconds." };
      }
      fadeOut = e.out;
    }
    const music = project.music;
    const already =
      (!inGiven || fadeIn === music.fadeIn) &&
      (!outGiven || fadeOut === music.fadeOut);
    if (already) {
      return { refused: "The music already fades that way." };
    }
    const parts: string[] = [];
    if (inGiven) {
      parts.push(`in over the first ${fadeIn} s`);
    }
    if (outGiven) {
      parts.push(`out over the last ${fadeOut} s`);
    }
    let summary: string;
    if (parts.length === 1) {
      summary = `Fade the music ${parts[0]}`;
    } else {
      summary = `Fade the music: ${parts.join(", ")}`;
    }
    return { change: { type: "music_fade", summary, fadeIn, fadeOut } };
  }

  if (e.type === "music_duck") {
    if (!project.music) {
      return { refused: "There is no music." };
    }
    const on = e.on;
    if (typeof on !== "boolean") {
      return { refused: NOT_POSSIBLE };
    }
    const music = project.music;
    if ((music.duck ?? false) === on) {
      return { refused: "The music is already set that way." };
    }
    const summary = on
      ? "Music goes lower when someone talks"
      : "Music stays at one level";
    return { change: { type: "music_duck", summary, on } };
  }

  if (e.type === "music_start") {
    if (!project.music) {
      return { refused: "There is no music." };
    }
    const music = project.music;
    if (music.pieces && music.pieces.length > 0) {
      return { refused: "The song is cut into pieces. Trim it in the Music tool." };
    }
    const seconds = e.seconds;
    if (typeof seconds !== "number" || seconds < 0 || seconds > music.duration - 1) {
      return { refused: "That is past the end of the song." };
    }
    if (Math.abs(seconds - music.startOffset) < 0.05) {
      return { refused: "The song already starts there." };
    }
    const summary = `Song starts ${seconds} s in`;
    return { change: { type: "music_start", summary, seconds } };
  }

  if (e.type === "remove_music") {
    if (!project.music) {
      return { refused: "There is no music." };
    }
    return { change: { type: "remove_music", summary: "Remove the music" } };
  }

  if (e.type === "clean_noise") {
    const resolved = resolveTargets();
    if ("refused" in resolved) {
      return { refused: resolved.refused };
    }
    const targets = resolved.clips;
    const clipIds = targets.map((c) => c.id);
    const summary = `Clean the background noise on ${targetLabel(targets.length)}`;
    return { change: { type: "clean_noise", summary, clipIds } };
  }

  if (e.type === "original_sound") {
    const resolved = resolveTargets();
    if ("refused" in resolved) {
      return { refused: resolved.refused };
    }
    const targets = resolved.clips.filter((clip) => Boolean(clip.audioAssetId));
    if (targets.length === 0) {
      return { refused: "No clip has cleaned sound to take back." };
    }
    const clipIds = targets.map((c) => c.id);
    const summary = `Back to the original sound on ${targetLabel(targets.length)}`;
    return { change: { type: "original_sound", summary, clipIds } };
  }

  return null;
}

export function applySound(draft: VideoProject, change: SoundChange): boolean {
  if (change.type === "sound_setting") {
    let changed = false;
    for (const id of change.clipIds) {
      const clip = draft.clips.find((c) => c.id === id);
      if (clip) {
        clip.audioFx = change.fx;
        changed = true;
      }
    }
    return changed;
  }
  if (change.type === "piece_volume") {
    let changed = false;
    for (const id of change.clipIds) {
      const clip = draft.clips.find((c) => c.id === id);
      if (clip) {
        clip.volume = change.volume;
        changed = true;
      }
    }
    return changed;
  }
  if (change.type === "music_fade") {
    if (!draft.music) {
      return false;
    }
    if (change.fadeIn !== null) {
      draft.music.fadeIn = change.fadeIn;
    }
    if (change.fadeOut !== null) {
      draft.music.fadeOut = change.fadeOut;
    }
    return true;
  }
  if (change.type === "music_duck") {
    if (!draft.music) {
      return false;
    }
    draft.music.duck = change.on;
    return true;
  }
  if (change.type === "music_start") {
    if (!draft.music) {
      return false;
    }
    draft.music.startOffset = change.seconds;
    return true;
  }
  if (change.type === "remove_music") {
    const had = draft.music !== null;
    draft.music = null;
    return had;
  }
  return false;
}
