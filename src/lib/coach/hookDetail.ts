import type { HookMeasures } from "@/lib/coach/hookMeasures";
import { HOOK_TARGETS } from "@/lib/coach/hookVerdict";
import { tiktokCheckDetails } from "@/lib/coach/tiktokChecks";
import { playbookValues } from "@/lib/coach/playbook";

export type CheckId = "face" | "captions" | "words" | "sound" | "opening" | "framing" | "spoken" | "length" | "music" | "claims" | "safebox" | "sentence" | "title" | "cover" | "spelling";
export type CheckStatus = "good" | "bad" | "middle" | "unchecked";
export type CheckDetail = {
  id: CheckId;
  title: string;
  status: CheckStatus;
  measured: string;
  target: string;
  note: string | null;
  badge?: string;
  /** Wrong phrases found, so the screen can jump to where they are written. */
  find?: string[];
};

function fmtTime(s: number): string {
  return `${s.toFixed(1)} s`;
}

export function hookCheckDetails(m: HookMeasures): CheckDetail[] {
  if (m.tiktok && m.tiktokFacts) {
    return tiktokCheckDetails(m, m.tiktokFacts, playbookValues());
  }
  const details: CheckDetail[] = [];

  // face
  if (!m.tiktok) {
    const target = "At least 18% of the picture's height by 1 s";
    let status: CheckStatus;
    let measured: string;
    let note: string | null = null;
    if (!m.faceSize) {
      status = "unchecked";
      measured = "Not checked";
    } else if (m.faceSize.kind === "big") {
      status = "good";
      measured = `Face is ${Math.round(m.faceSize.size * 100)}% of the picture`;
    } else if (m.faceSize.kind === "small") {
      status = "bad";
      measured = `Your face is small at the start (${Math.round(m.faceSize.size * 100)}% of the picture)`;
      note = "Zoom in until your face fills more of the picture.";
    } else {
      status = "bad";
      measured = "No face found in the first second";
      note = "Start on a shot where your face can be seen.";
    }
    details.push({ id: "face", title: "Close face", status, measured, target, note });
  }

  // captions
  {
    const target = `Captions starting by ${fmtTime(HOOK_TARGETS.captionsGoodBy)}`;
    let status: CheckStatus;
    let measured: string;
    if (!m.hasCaptions) {
      status = "bad";
      measured = "No captions on this video";
    } else if (m.firstWordAt !== null) {
      measured = `First word at ${fmtTime(m.firstWordAt)}`;
      if (m.firstWordAt <= HOOK_TARGETS.captionsGoodBy) {
        status = "good";
      } else if (m.firstWordAt > HOOK_TARGETS.captionsBadAfter) {
        status = "bad";
      } else {
        status = "middle";
      }
    } else {
      status = "middle";
      measured = "No captions on this video";
    }
    details.push({ id: "captions", title: "Captions", status, measured, target, note: null });
  }

  // words
  {
    const target = `Words on screen by ${fmtTime(HOOK_TARGETS.wordsGoodBy)}`;
    let status: CheckStatus;
    let measured: string;
    if (m.firstTextAt === null) {
      status = "bad";
      measured = "Nothing to read on screen";
    } else {
      measured = `First words at ${fmtTime(m.firstTextAt)}`;
      if (m.firstTextAt <= HOOK_TARGETS.wordsGoodBy) {
        status = "good";
      } else if (m.firstTextAt > HOOK_TARGETS.wordsBadAfter) {
        status = "bad";
      } else {
        status = "middle";
      }
    }
    const note = !m.hasCaptions && m.firstTextAt === null ? "Adding captions fixes this too." : null;
    details.push({ id: "words", title: "Words on screen", status, measured, target, note });
  }

  // sound
  {
    const target = `At least ${HOOK_TARGETS.soundGood}% of average`;
    let status: CheckStatus;
    let measured: string;
    if (m.openingLoudness === null) {
      status = "unchecked";
      measured = "Not measured";
    } else {
      measured = `${Math.round(m.openingLoudness)}% of the video's average in the first 3 s`;
      if (m.openingLoudness < HOOK_TARGETS.soundBad) {
        status = "bad";
      } else if (m.openingLoudness >= HOOK_TARGETS.soundGood) {
        status = "good";
      } else {
        status = "middle";
      }
    }
    details.push({ id: "sound", title: "Opening sound", status, measured, target, note: null });
  }

  // sentence
  if (!m.tiktok && m.openingStart) {
    const target = "Starts at the start of a sentence";
    const status: CheckStatus = m.openingStart.kind === "ok" ? "good" : "bad";
    let measured: string;
    if (m.openingStart.kind === "ok") {
      measured = `First word: "${m.openingStart.word}"`;
    } else if (m.openingStart.kind === "midSentence") {
      measured = `Starts mid-sentence, on "${m.openingStart.word}"`;
    } else {
      measured = `Starts on a filler word, "${m.openingStart.word}"`;
    }
    const note = m.openingStart.kind === "ok"
      ? null
      : "Move the start of the video to where the sentence begins.";
    details.push({ id: "sentence", title: "Sentence start", status, measured, target, note });
  }

  // title
  if (!m.tiktok && m.titleAtStart) {
    const target = "On from the first moment, for at least 3 s";
    const status: CheckStatus = m.titleAtStart.kind === "ok" ? "good" : "bad";
    let measured: string;
    if (m.titleAtStart.kind === "ok") {
      measured = "A title is up from the start";
    } else if (m.titleAtStart.kind === "none") {
      measured = "No title";
    } else if (m.titleAtStart.kind === "late") {
      measured = `Title appears at ${fmtTime(m.titleAtStart.at)}`;
    } else {
      measured = `Title leaves at ${fmtTime(m.titleAtStart.at)}`;
    }
    const note = m.titleAtStart.kind === "ok"
      ? null
      : "Add a title that stays up for the first 3 seconds.";
    details.push({ id: "title", title: "Title at the start", status, measured, target, note });
  }

  // title clear of face
  if (!m.tiktok && m.titleCover && (m.titleCover.kind === "clear" || m.titleCover.kind === "covered")) {
    const target = "No overlap with your face in the first 3 s";
    const status: CheckStatus = m.titleCover.kind === "clear" ? "good" : "bad";
    const measured = m.titleCover.kind === "clear"
      ? "Clear of your face"
      : `Covers your face at ${fmtTime(m.titleCover.at)}`;
    const note = m.titleCover.kind === "clear" ? null : "Move the title so your face shows.";
    details.push({ id: "cover", title: "Title clear of face", status, measured, target, note });
  }

  return details;
}
