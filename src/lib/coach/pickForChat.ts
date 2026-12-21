import { create } from "zustand";
import type { BestPart } from "@/lib/chat/chatBridge";
import { brokenRules } from "@/lib/coach/ruleCheck";

export const useCoachPick = create<{
  picks: Record<string, BestPart>;
  /** The pick now on the card for this project; null forgets it. */
  set: (projectId: string, pick: BestPart | null) => void;
}>((set, get) => ({
  picks: {},
  set: (projectId, pick) => {
    const picks = { ...get().picks };
    if (pick === null) {
      delete picks[projectId];
    } else {
      picks[projectId] = pick;
    }
    set({ picks });
  },
}));

/** one coach step in plain words */
export function plainNote(note: string): string {
  const hookPiece = note.match(/^hook: piece (\d+)$/);
  if (hookPiece) {
    return `The model chose piece ${hookPiece[1]} of its first pick as the hook, the line to open on.`;
  }
  if (note === "hook starts on its setup line") {
    return "The hook was made longer so it starts on the line that sets it up.";
  }
  if (note === "opening: a line that names the product") {
    return "The opening neither named the product nor said it works, and no line in the video does both, so the coach opened on the earliest line that names the product.";
  }
  if (note === "opening: two lines that name the product and say it works") {
    return "The opening neither named the product nor said it works, so the coach opened on two lines said one after the other that together name the product and say it works.";
  }
  if (note === "opening: a line that names the product and says it works") {
    return "The opening neither named the product nor said it works, so the coach opened on the line that names the product and says it works.";
  }
  if (note === "opening: a line that says it works") {
    return "The opening neither named the product nor said it works, and no line does both, so the coach opened on the earliest line that says it works.";
  }
  if (note.startsWith("story: missing ")) {
    return "The first pick had gaps (" + note.slice("story: ".length) + "), so the coach looked for lines to fill them.";
  }
  if (note.startsWith("asked again: ")) {
    return "The first pick was weak on " + note.slice("asked again: ".length) + ", so the model was asked a second time.";
  }
  return note;
}

function time(t: number): string {
  const total = Math.floor(t);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function pieceName(label: string | undefined): string {
  if (label === "Hook") {
    return "Opening (the hook, played first)";
  }
  if (label === "Why") {
    return "How it works";
  }
  if (!label) {
    return "Piece";
  }
  return label;
}

function trimWords(words: string): string {
  const trimmed = words.trim();
  if (trimmed.length > 200) {
    return trimmed.slice(0, 200) + "…";
  }
  return trimmed;
}

export function pickFacts(pick: BestPart | null | undefined): string {
  if (!pick || !pick.pieces || pick.pieces.length === 0) {
    return "";
  }

  let text = "\nCOACH'S PICK (the pieces on the pick card; the coach chose them, not the user. It is a proposal: the video is not cut until the user presses Use these pieces. From the chat only its Opening can be changed, with pick_opening):\n";

  pick.pieces.forEach((piece, index) => {
    const n = index + 1;
    const name = pieceName(piece.label);
    const start = time(piece.start);
    const end = time(piece.end);
    const words = trimWords(piece.words);
    const broken = brokenRules({
      words: piece.words,
      seconds: piece.end - piece.start,
      label: piece.label,
    });
    let rules = "";
    for (const b of broken) {
      rules += ` DOES NOT MEET THE RULE "${b.rule}" ${b.here}`;
    }
    text += `${n}. ${name} ${start}-${end} "${words}"${rules}\n`;
  });

  if (pick.why && pick.why.trim()) {
    text += `The coach's own reason: ${pick.why.trim()}\n`;
  }

  if (pick.notes && pick.notes.length > 0) {
    text += "How the coach got there:\n";
    const notes = pick.notes.slice(0, 10);
    for (const note of notes) {
      text += `- ${plainNote(note)}\n`;
    }
  }

  if (text.length > 2500) {
    text = text.slice(0, 2500);
  }
  if (!text.endsWith("\n")) {
    if (text.length >= 2500) {
      text = text.slice(0, 2499) + "\n";
    } else {
      text += "\n";
    }
  }

  return text;
}
