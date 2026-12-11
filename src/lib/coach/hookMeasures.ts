import type { TikTokFacts } from "@/lib/coach/tiktokChecks";
import { openingStart, titleAtStart, type OpeningStart, type TitleAtStart, type TitleCover, type FaceSize } from "@/lib/coach/hookRules";

export type Face = "close" | "small" | "none";

export function splitMarksByStrip<T extends { at: number }>(marks: T[], stripEnd: number): { onStrip: T[]; later: T[] } {
  const onStrip: T[] = [];
  const later: T[] = [];
  for (const mark of marks) {
    if (mark.at <= stripEnd) {
      onStrip.push(mark);
    } else {
      later.push(mark);
    }
  }
  return { onStrip, later };
}

export type HookInput = {
  duration: number;
  pieces: { start: number; end: number; still: boolean }[];
  texts: { start: number; end: number; text: string }[];
  cues: { start: number; end: number; text: string }[];
  loudness: number[] | null;
  step: number;
  laughs: number[] | null;
  faces: { time: number; face: Face }[] | null;
};
export type HookMeasures = {
  stillSeconds: number;
  cutsInFirst3: number;
  hasCaptions: boolean;
  firstWordAt: number | null;
  firstTextAt: number | null;
  openingText: string;
  laughsChecked: boolean;
  firstLaughAt: number | null;
  facesChecked: boolean;
  firstFaceAt: number | null;
  firstSmallFaceAt: number | null;
  openingLoudness: number | null;
  openingSpeech: string;
  firstOverlayAt: number | null;
  firstLoudAt: number | null;
  openingStart?: OpeningStart | null;
  titleAtStart?: TitleAtStart;
  titleCover?: TitleCover | null;
  faceSize?: FaceSize | null;
  tiktok?: boolean;
  tiktokFacts?: TikTokFacts;
};
export function measureHook(input: HookInput): HookMeasures {
  let stillSeconds = 0;
  for (const p of input.pieces) {
    if (p.still) {
      stillSeconds = p.end;
    } else {
      break;
    }
  }
  const cutsInFirst3 = input.pieces.filter(p => p.start > 0.05 && p.start <= 3).length;
  const hasCaptions = input.cues.length > 0;
  const firstWordAt = input.cues.length > 0 ? Math.min(...input.cues.map(c => c.start)) : null;
  const nonBlankTexts = input.texts.filter(t => t.text.trim() !== "");
  const nonBlankCues = input.cues.filter(c => c.text.trim() !== "");
  const allStarts = [...nonBlankTexts.map(t => t.start), ...nonBlankCues.map(c => c.start)];
  const firstTextAt = allStarts.length > 0 ? Math.min(...allStarts) : null;
  const openingTextItems = nonBlankTexts.filter(t => t.start < 3).sort((a, b) => a.start - b.start);
  const seen = new Set<string>();
  const uniqueTexts: string[] = [];
  for (const t of openingTextItems) {
    if (!seen.has(t.text)) {
      seen.add(t.text);
      uniqueTexts.push(t.text);
    }
  }
  const openingText = uniqueTexts.join(" / ");

  const openingSpeechItems = input.cues
    .filter(c => c.start < 6)
    .sort((a, b) => a.start - b.start)
    .map(c => c.text.trim())
    .filter(t => t !== "");
  const openingSpeech = openingSpeechItems.join(" ");

  const nonBlankTextsForOverlay = input.texts.filter(t => t.text.trim() !== "");
  const firstOverlayAt = nonBlankTextsForOverlay.length > 0
    ? Math.min(...nonBlankTextsForOverlay.map(t => t.start))
    : null;

  const laughsChecked = input.laughs !== null;
  const firstLaughAt = input.laughs && input.laughs.length > 0 ? Math.min(...input.laughs) : null;
  const facesChecked = Array.isArray(input.faces) && input.faces.length > 0;
  let firstFaceAt: number | null = null;
  let firstSmallFaceAt: number | null = null;
  if (input.faces) {
    const closeFaces = input.faces.filter(f => f.face === "close").map(f => f.time);
    const smallFaces = input.faces.filter(f => f.face === "small").map(f => f.time);
    firstFaceAt = closeFaces.length > 0 ? Math.min(...closeFaces) : null;
    firstSmallFaceAt = smallFaces.length > 0 ? Math.min(...smallFaces) : null;
  }
  let openingLoudness: number | null = null;
  if (input.loudness && input.loudness.length > 0) {
    const allMean = input.loudness.reduce((a, b) => a + b, 0) / input.loudness.length;
    if (allMean > 0) {
      const openingBins = input.loudness.filter((_, i) => i * input.step < 3);
      if (openingBins.length > 0) {
        const openingMean = openingBins.reduce((a, b) => a + b, 0) / openingBins.length;
        openingLoudness = Math.round((openingMean / allMean) * 100);
      }
    }
  }
  let firstLoudAt: number | null = null;
  if (input.loudness && input.loudness.length > 0) {
    const mean = input.loudness.reduce((a, b) => a + b, 0) / input.loudness.length;
    if (mean > 0) {
      const idx = input.loudness.findIndex(v => v >= 0.5 * mean);
      if (idx >= 0) {
        firstLoudAt = idx * input.step;
      }
    }
  }
  return {
    stillSeconds,
    cutsInFirst3,
    hasCaptions,
    firstWordAt,
    firstTextAt,
    openingText,
    laughsChecked,
    firstLaughAt,
    facesChecked,
    firstFaceAt,
    firstSmallFaceAt,
    openingLoudness,
    openingSpeech,
    firstOverlayAt,
    firstLoudAt,
    openingStart: openingStart(input.cues),
    titleAtStart: titleAtStart(input.texts, input.duration),
  };
}
