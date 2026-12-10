export type OpeningStart = { kind: "ok" | "midSentence" | "filler"; word: string };

export type TitleAtStart = { kind: "ok" | "none" | "late" | "short"; at: number };

export function holdTitle(
  texts: { id: string; start: number; end: number; text: string }[],
  duration: number
): { id: string; start: number; end: number } | null {
  const nonBlank = texts.filter((t) => t.text.trim().length > 0);
  if (nonBlank.length === 0) {
    return null;
  }

  let best = nonBlank[0];
  for (const t of nonBlank) {
    if (t.start < best.start) {
      best = t;
    }
  }

  return {
    id: best.id,
    start: 0,
    end: Math.max(best.end, Math.min(3, duration)),
  };
}

export function titleAtStart(
  texts: { start: number; end: number; text: string }[],
  duration: number
): TitleAtStart {
  // Ignore texts that are blank after trim()
  const nonBlank = texts.filter((t) => t.text.trim().length > 0);

  if (nonBlank.length === 0) {
    return { kind: "none", at: 0 };
  }

  // Find texts with start <= 0.1
  const startingTexts = nonBlank.filter((t) => t.start <= 0.1);

  if (startingTexts.length === 0) {
    // Find earliest start among all non-blank texts
    let earliestStart = nonBlank[0].start;
    for (const t of nonBlank) {
      if (t.start < earliestStart) {
        earliestStart = t.start;
      }
    }
    return { kind: "late", at: earliestStart };
  }

  // Coverage: starting from those, extend the covered end with any text that starts no later than covered end + 0.1
  // Sort by start to make extension logic easier, though order shouldn't matter
  const sorted = [...nonBlank].sort((a, b) => a.start - b.start);

  let coveredEnd = -Infinity;
  for (const t of startingTexts) {
    if (t.end > coveredEnd) {
      coveredEnd = t.end;
    }
  }

  // Extend coverage
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of sorted) {
      if (t.start <= coveredEnd + 0.1 && t.end > coveredEnd) {
        coveredEnd = t.end;
        changed = true;
      }
    }
  }

  const needed = Math.min(3, duration);
  if (coveredEnd >= needed - 0.05) {
    return { kind: "ok", at: coveredEnd };
  } else {
    return { kind: "short", at: coveredEnd };
  }
}

const FILLER_WORDS = new Set([
  "um", "uh", "er", "erm", "and", "but", "so", "or", "because", "cause", "'cause",
]);

function stripPunctuation(token: string): string {
  // Remove leading and trailing punctuation (non-alphanumeric characters)
  let start = 0;
  let end = token.length;
  while (start < end && !/[\p{L}\p{N}]/u.test(token[start])) {
    start++;
  }
  while (end > start && !/[\p{L}\p{N}]/u.test(token[end - 1])) {
    end--;
  }
  return token.slice(start, end);
}

function hasLetterOrDigit(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

function firstWordWithLetterOrDigit(text: string): string | null {
  const tokens = text.split(/\s+/);
  for (const token of tokens) {
    if (hasLetterOrDigit(token)) {
      const stripped = stripPunctuation(token);
      if (stripped.length > 0) {
        return stripped;
      }
    }
  }
  return null;
}

export function openingStart(cues: { start: number; text: string }[]): OpeningStart | null {
  // Find the cue with the smallest start whose text has at least one letter or digit
  let bestCue: { start: number; text: string } | null = null;
  for (const cue of cues) {
    if (hasLetterOrDigit(cue.text)) {
      if (bestCue === null || cue.start < bestCue.start) {
        bestCue = cue;
      }
    }
  }

  if (bestCue === null) {
    return null;
  }

  const word = firstWordWithLetterOrDigit(bestCue.text);
  if (word === null) {
    return null;
  }

  const lowerWord = word.toLowerCase();

  // Filler wins over midSentence
  if (FILLER_WORDS.has(lowerWord)) {
    return { kind: "filler", word };
  }

  // Check midSentence conditions
  const textStartsWithEllipsis =
    bestCue.text.startsWith("...") || bestCue.text.startsWith("\u2026");

  const wordStartsLowercase = /^\p{Ll}/u.test(word);
  const wordHasNoCapital = !/\p{Lu}/u.test(word);
  const anyCueStartsWithCapital = cues.some((cue) => {
    const w = firstWordWithLetterOrDigit(cue.text);
    return w !== null && /^\p{Lu}/u.test(w);
  });

  if (textStartsWithEllipsis || (wordStartsLowercase && wordHasNoCapital && anyCueStartsWithCapital)) {
    return { kind: "midSentence", word };
  }

  return { kind: "ok", word };
}

export type Box = { x: number; y: number; w: number; h: number };

function isSeenLandmark(
  lm: { x: number; y: number; visibility?: number } | undefined
): lm is { x: number; y: number; visibility?: number } {
  return !!lm && (lm.visibility ?? 1) > 0.5;
}

export function faceBoxFromPose(
  lm: { x: number; y: number; visibility?: number }[],
  width: number,
  height: number
): Box | null {
  if (width <= 0 || height <= 0) {
    return null;
  }

  const nose = lm[0];
  if (!isSeenLandmark(nose)) {
    return null;
  }

  const noseX = nose.x * width;
  const noseY = nose.y * height;

  let eyeYSum = 0;
  let eyeCount = 0;
  for (const index of [2, 5]) {
    const point = lm[index];
    if (isSeenLandmark(point)) {
      eyeYSum += point.y * height;
      eyeCount += 1;
    }
  }

  let mouthYSum = 0;
  let mouthCount = 0;
  for (const index of [9, 10]) {
    const point = lm[index];
    if (isSeenLandmark(point)) {
      mouthYSum += point.y * height;
      mouthCount += 1;
    }
  }

  const eyeMouth =
    eyeCount > 0 && mouthCount > 0
      ? Math.abs(eyeYSum / eyeCount - mouthYSum / mouthCount)
      : 0;

  const leftEar = lm[7];
  const rightEar = lm[8];
  let ears = 0;
  if (isSeenLandmark(leftEar) && isSeenLandmark(rightEar)) {
    ears = Math.hypot(
      (leftEar.x - rightEar.x) * width,
      (leftEar.y - rightEar.y) * height
    );
  }

  const leftShoulder = lm[11];
  const rightShoulder = lm[12];
  let shoulders = 0;
  if (isSeenLandmark(leftShoulder) && isSeenLandmark(rightShoulder)) {
    shoulders = Math.hypot(
      (leftShoulder.x - rightShoulder.x) * width,
      (leftShoulder.y - rightShoulder.y) * height
    );
  }

  const faceH = Math.max(eyeMouth * 2.6, ears * 1.25, shoulders * 0.5);
  if (faceH <= 0) {
    return null;
  }

  const faceW = faceH * 0.8;

  return {
    x: (noseX - faceW / 2) / width,
    y: (noseY - faceH / 2) / height,
    w: faceW / width,
    h: faceH / height,
  };
}

export function coveredShare(face: Box, title: Box): number {
  if (face.w <= 0 || face.h <= 0) {
    return 0;
  }

  const overlapX = Math.max(
    0,
    Math.min(face.x + face.w, title.x + title.w) - Math.max(face.x, title.x)
  );
  const overlapY = Math.max(
    0,
    Math.min(face.y + face.h, title.y + title.h) - Math.max(face.y, title.y)
  );
  const overlapArea = overlapX * overlapY;
  if (overlapArea <= 0) {
    return 0;
  }

  return Math.min(1, overlapArea / (face.w * face.h));
}

export type TitleCover = {
  kind: "clear" | "covered" | "noFace";
  at: number;
  share: number;
  faces: Box[];
};

export function titleCover(
  samples: { time: number; face: Box | null; titles: Box[] }[]
): TitleCover | null {
  const counted = samples.filter((sample) => sample.titles.length > 0);
  if (counted.length === 0) {
    return null;
  }

  const faces = counted
    .map((sample) => sample.face)
    .filter((face): face is Box => face !== null);

  if (faces.length === 0) {
    return { kind: "noFace", at: 0, share: 0, faces: [] };
  }

  const COVER_EPS = 1e-12;
  let largestShare = 0;
  let firstCoveredAt: number | null = null;

  for (const sample of counted) {
    let sampleShare = 0;

    if (sample.face) {
      for (const title of sample.titles) {
        const share = coveredShare(sample.face, title);
        if (share > sampleShare) {
          sampleShare = share;
        }
      }
    }

    if (sampleShare > largestShare) {
      largestShare = sampleShare;
    }

    if (sampleShare > 0.1 + COVER_EPS && firstCoveredAt === null) {
      firstCoveredAt = sample.time;
    }
  }

  if (firstCoveredAt !== null) {
    return { kind: "covered", at: firstCoveredAt, share: largestShare, faces };
  }

  return { kind: "clear", at: 0, share: largestShare, faces };
}

export function clearSpot(
  rectAt: (y: number) => Box,
  currentY: number,
  faces: Box[]
): number | null {
  const EPS = 1e-12;
  let bestY: number | null = null;
  let bestDistance = Infinity;

  for (let i = 10; i <= 70; i += 1) {
    const y = i / 100;
    const rect = rectAt(y);
    const top = rect.y;
    const bottom = rect.y + rect.h;

    if (top < 0.08 - EPS || bottom > 0.68 + EPS) {
      continue;
    }

    let blocked = false;
    for (const face of faces) {
      if (coveredShare(face, rect) > EPS) {
        blocked = true;
        break;
      }
    }

    if (blocked) {
      continue;
    }

    const distance = Math.abs(y - currentY);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestY = y;
    }
  }

  if (bestY === null) {
    return null;
  }

  return Math.round(bestY * 100) / 100;
}
