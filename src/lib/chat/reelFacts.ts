import type { VideoProject } from "@/lib/models/project";
import { layoutClips, projectDuration } from "@/lib/models/timeline";
import { isTikTok, TIKTOK_FACTS_LINE } from "@/lib/coach/audience";
import { screenPictures } from "@/lib/chat/areas/picturesArea";
import { upperLines } from "@/lib/chat/areas/timingArea";

export function fmtTime(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  const sStr = s.toFixed(1);
  const dotIndex = sStr.indexOf(".");
  const intPart = sStr.slice(0, dotIndex);
  const decPart = sStr.slice(dotIndex);
  return `${m}:${intPart.padStart(2, "0")}${decPart}`;
}

export function screenTexts(project: VideoProject) {
  return project.overlays
    .filter((o): o is Extract<typeof o, { kind: "text" }> => o.kind === "text" && o.text.trim() !== "")
    .sort((a, b) => a.start - b.start);
}

export function reelFacts(project: VideoProject): string {
  const blocks: string[] = [];

  // Name and length
  const dur = projectDuration(project.clips);
  blocks.push(`Name: ${project.name}\nLength: ${dur.toFixed(1)} seconds`);

  // Pieces in order
  const layouts = layoutClips(project.clips);
  if (layouts.length) {
    const lines = layouts.map(
      (l) => `${l.index + 1}. ${l.clip.name} (${fmtTime(l.start)} to ${fmtTime(l.end)})`,
    );
    blocks.push(`Pieces in order:\n${lines.join("\n")}`);
  }

  // Words on screen
  const textOverlays = screenTexts(project);
  if (textOverlays.length) {
    const lines = textOverlays.map(
      (o, i) => `- T${i + 1} ${fmtTime(o.start)} to ${fmtTime(o.end)}: "${o.text.replace(/\n/g, " ")}"`,
    );
    blocks.push(`Words on screen:\n${lines.join("\n")}`);
  } else {
    blocks.push("Words on screen: none. There is no text on the video yet, so no T1 exists: set_text cannot be used; use add_title to put words on screen.");
  }

  // Top-track pieces
  const uppers = project.uppers ?? [];
  if (uppers.length) {
    const lines = upperLines(project);
    blocks.push(`Top-track pieces (video laid over the main video):\n${lines.join("\n")}`);
  }

  // Pictures on screen
  const pictureOverlays = screenPictures(project);
  if (pictureOverlays.length) {
    const lines = pictureOverlays.map(
      (o, i) => `- P${i + 1} ${fmtTime(o.start)} to ${fmtTime(o.end)}: ${o.name.slice(0, 40)}`,
    );
    blocks.push(`Pictures on screen:\n${lines.join("\n")}`);
  }

  // Captions
  const cues = [...project.cues].sort((a, b) => a.start - b.start);
  if (cues.length) {
    const oneLinePerCue: string[] = [];
    for (const cue of cues) {
      const words = cue.text.split(/\s+/).filter(Boolean);
      if (words.length === 0) continue;
      oneLinePerCue.push(`${fmtTime(cue.start)} ${words.join(" ")}`);
    }

    let lines: string[];
    if (oneLinePerCue.join("\n").length > 12000) {
      lines = [];
      let current: { time: number; words: string[] } | null = null;
      for (const cue of cues) {
        const words = cue.text.split(/\s+/).filter(Boolean);
        for (const word of words) {
          if (!current || current.words.length >= 12) {
            if (current) lines.push(`${fmtTime(current.time)} ${current.words.join(" ")}`);
            current = { time: cue.start, words: [word] };
          } else {
            current.words.push(word);
          }
        }
      }
      if (current) lines.push(`${fmtTime(current.time)} ${current.words.join(" ")}`);
    } else {
      lines = oneLinePerCue;
    }
    blocks.push(`What is said (captions):\n${lines.join("\n")}`);
  } else {
    blocks.push("What is said (captions): none yet. This video has no captions, so the words said in it are unknown.");
  }

  // Music
  if (project.music) {
    const vol = Math.round(project.music.volume * 100);
    blocks.push(`Music: ${project.music.name}, volume ${vol}%`);
  } else {
    blocks.push("Music: none");
  }

  const result = blocks.join("\n\n");
  if (isTikTok(project)) {
    const prefix = `${TIKTOK_FACTS_LINE}\n`;
    const maxBody = 18000 - prefix.length;
    const body = result.length > maxBody ? result.slice(0, maxBody) : result;
    return `${prefix}${body}`;
  }
  const body = result.length > 18000 ? result.slice(0, 18000) : result;
  return body;
}
