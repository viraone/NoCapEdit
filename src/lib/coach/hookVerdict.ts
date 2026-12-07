import type { HookMeasures } from "@/lib/coach/hookMeasures";

export type HookVerdict = { level: "weak" | "okay" | "strong"; good: string[]; bad: string[] };

export const HOOK_TARGETS = {
  faceGoodBy: 1,
  faceBadAfter: 3,
  captionsGoodBy: 1.5,
  captionsBadAfter: 3,
  wordsGoodBy: 0.5,
  wordsBadAfter: 3,
  soundGood: 100,
  soundBad: 50,
} as const;

function fmtTime(s: number): string {
  return `${s.toFixed(1)} s`;
}

export function hookVerdict(m: HookMeasures): HookVerdict {
  const good: string[] = [];
  const bad: string[] = [];

  // face (only when m.facesChecked)
  if (m.facesChecked) {
    if (m.firstFaceAt !== null && m.firstFaceAt <= HOOK_TARGETS.faceGoodBy) {
      good.push(`A face fills the screen at ${fmtTime(m.firstFaceAt)}`);
    } else if (m.firstFaceAt !== null && m.firstFaceAt > HOOK_TARGETS.faceBadAfter) {
      bad.push(`The first close face comes at ${fmtTime(m.firstFaceAt)}`);
    } else if (m.firstFaceAt === null) {
      bad.push("No close face in the pictures checked");
    }
  }

  // speech
  if (!m.hasCaptions) {
    bad.push("No captions: many people watch with the sound off");
  } else if (m.firstWordAt !== null && m.firstWordAt <= HOOK_TARGETS.captionsGoodBy) {
    good.push(`Someone is talking by ${fmtTime(m.firstWordAt)}`);
  } else if (m.firstWordAt !== null && m.firstWordAt > HOOK_TARGETS.captionsBadAfter) {
    bad.push(`The first spoken words come at ${fmtTime(m.firstWordAt)}`);
  }

  // words on screen
  if (m.firstTextAt !== null && m.firstTextAt <= HOOK_TARGETS.wordsGoodBy) {
    good.push("Words are on screen from the start");
  } else if (m.firstTextAt === null || m.firstTextAt > HOOK_TARGETS.wordsBadAfter) {
    bad.push("Nothing to read in the first 3 s");
  }

  // still
  if (m.stillSeconds > 1.5) {
    bad.push(`It opens on a still picture for ${fmtTime(m.stillSeconds)}`);
  }

  // laugh
  if (m.laughsChecked && m.firstLaughAt !== null && m.firstLaughAt <= 6) {
    good.push(`A laugh lands at ${fmtTime(m.firstLaughAt)}`);
  }

  // loudness
  if (m.openingLoudness !== null) {
    if (m.openingLoudness < HOOK_TARGETS.soundBad) {
      bad.push(`The first 3 s are much quieter than the rest (${m.openingLoudness}% of average)`);
    } else if (m.openingLoudness >= HOOK_TARGETS.soundGood) {
      good.push("The sound is strong from the start");
    }
  }

  let level: HookVerdict["level"];
  if (bad.length >= 2) {
    level = "weak";
  } else if (bad.length === 0 && good.length >= 2) {
    level = "strong";
  } else {
    level = "okay";
  }

  return { level, good, bad };
}

export function measureLines(m: HookMeasures): { label: string; value: string }[] {
  const lines: { label: string; value: string }[] = [];

  // First close face
  let faceValue: string;
  if (!m.facesChecked) {
    faceValue = "not checked";
  } else if (m.firstFaceAt === null) {
    faceValue = "none seen";
  } else {
    faceValue = fmtTime(m.firstFaceAt);
  }
  lines.push({ label: "First close face", value: faceValue });

  // First spoken word
  let wordValue: string;
  if (!m.hasCaptions) {
    wordValue = "unknown";
  } else if (m.firstWordAt === null) {
    wordValue = "no captions";
  } else {
    wordValue = fmtTime(m.firstWordAt);
  }
  lines.push({ label: "First spoken word", value: wordValue });

  // First words on screen
  let textValue: string;
  if (m.firstTextAt === null) {
    textValue = "none";
  } else {
    textValue = fmtTime(m.firstTextAt);
  }
  lines.push({ label: "First words on screen", value: textValue });

  // First laugh
  let laughValue: string;
  if (!m.laughsChecked) {
    laughValue = "not checked";
  } else if (m.firstLaughAt === null) {
    laughValue = "none found";
  } else {
    laughValue = fmtTime(m.firstLaughAt);
  }
  lines.push({ label: "First laugh", value: laughValue });

  // Opening sound
  let soundValue: string;
  if (m.openingLoudness === null) {
    soundValue = "unknown";
  } else {
    soundValue = `${m.openingLoudness}% of average`;
  }
  lines.push({ label: "Opening sound", value: soundValue });

  // Cuts in first 3 s
  lines.push({ label: "Cuts in first 3 s", value: String(m.cutsInFirst3) });

  // Opens on a still
  let stillValue: string;
  if (m.stillSeconds > 0) {
    stillValue = fmtTime(m.stillSeconds);
  } else {
    stillValue = "no";
  }
  lines.push({ label: "Opens on a still", value: stillValue });

  return lines;
}
