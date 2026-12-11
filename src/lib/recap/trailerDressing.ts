import type { CaptionCue, TextOverlay, WordTiming } from "@/lib/models/project";
import { createTextOverlay } from "@/lib/models/project";
import { buildCues, CAPTION_RULES } from "@/lib/speech/captionBuilder";
import { titleStyle } from "@/lib/recap/titleStyles";

/** Re-groups cues into one word per cue, in start order. Input is not mutated. */
export function oneWordCues(cues: CaptionCue[]): CaptionCue[] {
  if (!cues.length) return [];
  const words: WordTiming[] = [];
  for (const cue of cues) {
    if (cue.words?.length) {
      for (const w of cue.words) words.push({ text: w.text, start: w.start, end: w.end });
      continue;
    }
    const tokens = cue.text.split(/\s+/).filter(Boolean);
    const span = Math.max(0.01, cue.end - cue.start);
    const step = span / tokens.length;
    tokens.forEach((text, i) => {
      words.push({ text, start: cue.start + i * step, end: cue.start + (i + 1) * step });
    });
  }
  return buildCues(words, { ...CAPTION_RULES, maxWords: 1 });
}

export interface TrailerPiece {
  start: number;
  end: number;
  name: string;
}

/**
 * Name tags (neighbouring same-name pieces joined) plus an optional closing line, and optional hook
 * words near the top for the first three seconds. Pieces are in trailer order, which need not be
 * time order: the opening moment can come from anywhere in the source.
 */
export function trailerOverlays(pieces: TrailerPiece[], closing: string, hookWords = "", punchy = false, styleId?: string): TextOverlay[] {
  const overlays: TextOverlay[] = [];

  const hook = hookWords.trim();
  const total = pieces.reduce((max, piece) => Math.max(max, piece.end), 0);
  if (hook && total > 0) {
    const style = styleId ? titleStyle(styleId) : null;
    const overlay: TextOverlay = {
      ...createTextOverlay("title", 0, Math.min(3, total)),
      text: hook,
      color: style ? style.color : "#ffffff",
      background: style ? style.background : (punchy ? "#000000" : null),
      x: 0.5,
      // Below the top safe area even when the line wraps to three rows, and well above the name tags.
      y: punchy ? 0.2 : 0.23,
      fontSize: style ? style.fontSize : (punchy ? 0.048 : 0.034),
      maxWidth: 0.78,
      bold: true,
    };
    if (style) {
      overlay.fontFamily = style.fontFamily;
      overlay.animation = style.animation;
      if (style.wordStyle) overlay.wordStyle = style.wordStyle as TextOverlay["wordStyle"];
      if (style.uppercase) overlay.uppercase = true;
    }
    overlays.push(overlay);
  }

  let spanStart = 0;
  let spanEnd = 0;
  let spanName = "";
  let hasSpan = false;

  const flush = (): void => {
    if (hasSpan && spanName.trim()) {
      overlays.push({
        ...createTextOverlay("title", spanStart, spanEnd),
        text: spanName,
        color: "#000000",
        background: "#ffffff",
        x: 0.5,
        y: 0.62,
        fontSize: punchy ? 0.036 : 0.026,
        maxWidth: 0.8,
        bold: true,
      });
    }
    hasSpan = false;
  };

  for (const piece of pieces) {
    const name = piece.name.trim();
    if (hasSpan && name === spanName) {
      spanEnd = piece.end;
      continue;
    }
    flush();
    spanStart = piece.start;
    spanEnd = piece.end;
    spanName = name;
    hasSpan = true;
  }
  flush();

  const last = pieces[pieces.length - 1];
  const text = closing.trim();
  if (text && last) {
    overlays.push({
      ...createTextOverlay("title", last.start, last.end),
      text,
      color: "#ffffff",
      background: punchy ? "#000000" : null,
      x: 0.5,
      y: 0.52,
      fontSize: punchy ? 0.036 : 0.026,
      maxWidth: 0.8,
      bold: true,
    });
  }

  return overlays;
}

export function endCardOverlays(start: number, end: number, headline: string, details: string, styleId?: string): TextOverlay[] {
  const overlays: TextOverlay[] = [];
  const trimmedHeadline = headline.trim() || "Follow for the next show";
  overlays.push({
    ...createTextOverlay("title", start, end),
    text: trimmedHeadline,
    color: "#ffffff",
    background: null,
    x: 0.5,
    y: 0.4,
    fontSize: 0.06,
    maxWidth: 0.85,
    bold: true,
  });

  const trimmedDetails = details.trim();
  if (trimmedDetails) {
    overlays.push({
      ...createTextOverlay("title", start, end),
      text: trimmedDetails,
      color: "#fde047",
      background: null,
      x: 0.5,
      y: 0.64,
      fontSize: 0.042,
      maxWidth: 0.85,
      bold: true,
    });
  }

  if (styleId && styleId !== "plain") {
    const style = titleStyle(styleId);
    const headlineOverlay = overlays[0];
    headlineOverlay.fontFamily = style.fontFamily;
    headlineOverlay.color = style.color;
    headlineOverlay.background = style.background;
    headlineOverlay.fontSize = style.fontSize;
    headlineOverlay.animation = style.animation;
    if (style.wordStyle) headlineOverlay.wordStyle = style.wordStyle as TextOverlay["wordStyle"];
    if (style.uppercase) headlineOverlay.uppercase = true;
    if (overlays.length > 1) {
      overlays[1].fontFamily = style.fontFamily;
    }
  }

  return overlays;
}
