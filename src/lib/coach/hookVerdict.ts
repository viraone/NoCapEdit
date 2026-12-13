import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { hookCheckDetails } from "@/lib/coach/hookDetail";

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

  if (m.tiktok) {
    if (m.tiktokFacts) {
      for (const d of hookCheckDetails(m)) {
        if (d.status === "good") {
          good.push(d.measured);
        } else if (d.status === "bad") {
          bad.push(d.badge === "Do this first" ? `Cut it down first: ${d.measured}` : d.measured);
        }
      }
    } else {
      for (const d of hookCheckDetails(m)) {
        if (d.status === "good" || d.status === "middle") {
          good.push(d.measured);
        } else if (d.status === "bad") {
          bad.push(d.measured);
        }
      }

      // still
      if (m.stillSeconds > 1.5) {
        bad.push(`It opens on a still picture for ${fmtTime(m.stillSeconds)}`);
      }
    }
  } else {
    // face (judged by measured faceSize, not AI)
    if (m.faceSize) {
      if (m.faceSize.kind === "big") {
        if (m.faceSize.at === 0) {
          good.push("A big face from the first moment");
        } else {
          good.push(`A big face by ${m.faceSize.at.toFixed(1)} s`);
        }
      } else if (m.faceSize.kind === "small") {
        bad.push(`Your face is small at the start (${Math.round(m.faceSize.size * 100)}% of the picture)`);
      } else {
        bad.push("No face found in the first second");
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

    // sentence start
    if (m.openingStart) {
      if (m.openingStart.kind === "ok") {
        good.push("It starts on a whole sentence");
      } else if (m.openingStart.kind === "midSentence") {
        bad.push(`It starts mid-sentence, on "${m.openingStart.word}"`);
      } else if (m.openingStart.kind === "filler") {
        bad.push(`It starts on a filler word, "${m.openingStart.word}"`);
      }
    }

    // title at start
    if (m.titleAtStart) {
      if (m.titleAtStart.kind === "ok") {
        good.push("A title is up from the start");
      } else if (m.titleAtStart.kind === "none") {
        bad.push("No title on screen at the start");
      } else if (m.titleAtStart.kind === "late") {
        bad.push(`The title only appears at ${fmtTime(m.titleAtStart.at)}`);
      } else if (m.titleAtStart.kind === "short") {
        bad.push(`The title is gone after ${fmtTime(m.titleAtStart.at)}`);
      }
    }

    // title clear of face
    if (m.titleCover) {
      if (m.titleCover.kind === "clear") {
        good.push("The title does not cover your face");
      } else if (m.titleCover.kind === "covered") {
        bad.push(`The title covers your face at ${fmtTime(m.titleCover.at)}`);
      }
    }
  }

  let level: HookVerdict["level"];
  if (m.tiktok && m.tiktokFacts) {
    const details = hookCheckDetails(m);
    const openingBad = details.some(d => d.id === "opening" && d.status === "bad");
    const claimsBad = details.some(d => d.id === "claims" && d.status === "bad");
    if (openingBad || claimsBad) {
      level = "weak";
    } else if (bad.length >= 2) {
      level = "weak";
    } else if (bad.length === 0 && good.length >= 2) {
      level = "strong";
    } else {
      level = "okay";
    }
  } else {
    if (bad.length >= 2) {
      level = "weak";
    } else if (bad.length === 0 && good.length >= 2) {
      level = "strong";
    } else {
      level = "okay";
    }
  }

  return { level, good, bad };
}

export function measureLines(m: HookMeasures): { label: string; value: string }[] {
  if (m.tiktok && m.tiktokFacts) {
    return hookCheckDetails(m).map((d) => ({ label: d.title, value: d.measured }));
  }

  const lines: { label: string; value: string }[] = [];

  // First close face
  if (!m.tiktok) {
    let faceValue: string;
    if (m.faceSize) {
      if (m.faceSize.kind === "big") {
        faceValue = `big (${Math.round(m.faceSize.size * 100)}% of the picture)`;
      } else if (m.faceSize.kind === "small") {
        faceValue = `small (${Math.round(m.faceSize.size * 100)}% of the picture)`;
      } else {
        faceValue = "none found";
      }
    } else {
      if (!m.facesChecked) {
        faceValue = "not checked";
      } else if (m.firstFaceAt === null) {
        faceValue = "none seen";
      } else {
        faceValue = fmtTime(m.firstFaceAt);
      }
    }
    lines.push({ label: "First close face", value: faceValue });
  }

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
  if (!m.tiktok) {
    let laughValue: string;
    if (!m.laughsChecked) {
      laughValue = "not checked";
    } else if (m.firstLaughAt === null) {
      laughValue = "none found";
    } else {
      laughValue = fmtTime(m.firstLaughAt);
    }
    lines.push({ label: "First laugh", value: laughValue });
  }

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
