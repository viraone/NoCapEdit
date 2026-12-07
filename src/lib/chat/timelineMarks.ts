import type { PlannedChange } from "@/lib/chat/changeTypes";
import type { ChatMessage } from "@/lib/chat/chatStore";
import type { Range } from "@/lib/chat/transcriptCuts";
import { mergeRanges } from "@/lib/chat/transcriptCuts";

const EMPTY: PlannedChange[] = [];

export function pendingChanges(
  messages: ChatMessage[] | undefined,
  print: string,
): PlannedChange[] {
  if (!messages) return EMPTY;
  for (let i = messages.length - 1; i >= 0; i--) {
    const proposal = messages[i].proposal;
    if (!proposal) continue;
    if (proposal.after) return EMPTY;
    if (proposal.basis !== print) return EMPTY;
    return proposal.changes;
  }
  return EMPTY;
}

export interface TimelineMarks {
  pieces: Record<string, { kind: string; label: string }>;
  texts: string[];
  cues: string[];
  music: string | null;
  cuts: Range[];
  highlights: { from: number; to: number; label: string }[];
}

export function timelineMarks(changes: PlannedChange[]): TimelineMarks {
  const pieces: Record<string, { kind: string; label: string }> = {};
  const texts: string[] = [];
  const cues: string[] = [];
  let music: string | null = null;
  const collected: Range[] = [];
  const highlights: { from: number; to: number; label: string }[] = [];

  for (const change of changes) {
    switch (change.type) {
      case "remove_piece": {
        pieces[change.clipId] = { kind: "cut", label: "AI: cut" };
        break;
      }
      case "move_piece": {
        const existing = pieces[change.clipId];
        if (existing && existing.kind === "cut") break;
        const label = "move to " + change.to;
        if (existing) {
          pieces[change.clipId] = { kind: existing.kind, label: existing.label + ", " + label };
        } else {
          pieces[change.clipId] = { kind: "move", label: "AI: " + label };
        }
        break;
      }
      case "trim_piece": {
        const existing = pieces[change.clipId];
        if (existing && existing.kind === "cut") break;
        const label = "trim";
        if (existing) {
          pieces[change.clipId] = { kind: existing.kind, label: existing.label + ", " + label };
        } else {
          pieces[change.clipId] = { kind: "trim", label: "AI: " + label };
        }
        break;
      }
      case "set_text": {
        if (!texts.includes(change.overlayId)) texts.push(change.overlayId);
        break;
      }
      case "fix_caption": {
        if (!cues.includes(change.cueId)) cues.push(change.cueId);
        break;
      }
      case "music_volume": {
        music = "AI: music " + change.percent + "%";
        break;
      }
      case "cut_words": {
        for (const r of change.ranges) collected.push(r);
        break;
      }
      case "cut_fillers": {
        for (const r of change.ranges) collected.push(r);
        break;
      }
      case "tighten_pauses": {
        for (const r of change.ranges) collected.push(r);
        break;
      }
      case "cut_start": {
        collected.push({ from: 0, to: change.seconds });
        break;
      }
      case "keep_laughs": {
        for (const r of change.ranges) collected.push(r);
        break;
      }
      case "fit_length": {
        for (const r of change.ranges) collected.push(r);
        break;
      }
      case "open_with_laugh": {
        highlights.push({ from: change.from, to: change.to, label: "copied to the front" });
        break;
      }
      case "zoom_laugh": {
        highlights.push({ from: change.from, to: change.to, label: "zoom" });
        break;
      }
    }
  }

  return { pieces, texts, cues, music, cuts: mergeRanges(collected), highlights };
}
