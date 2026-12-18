export type MissingPart = { name: string; reason: string };

const shownNameMap: Record<string, string> = {
  Why: "How it works",
  Proof: "Proof",
  Ending: "Ending",
};

const reasonText: Record<string, Record<string, string>> = {
  none: {
    Why: "I found no line that explains how it works.",
    Proof: "I found no line telling of something that already happened, such as a smell that went away.",
    Ending: "I found no closing line that fits.",
  },
  noRoom: {
    Why: "there is a line for it, but it did not fit in {max} seconds.",
    Proof: "there is a line for it, but it did not fit in {max} seconds.",
    Ending: "there is a line for it, but it did not fit in {max} seconds.",
  },
  noModel: {
    Why: "the AI did not answer, so it was not checked. Pick again to retry.",
    Proof: "the AI did not answer, so it was not checked. Pick again to retry.",
    Ending: "the AI did not answer, so it was not checked. Pick again to retry.",
  },
  proofLast: {
    Why: "the Proof line comes later in the video, so it ends the cut.",
    Proof: "the Proof line comes later in the video, so it ends the cut.",
    Ending: "the Proof line comes later in the video, so it ends the cut.",
  },
};

export function missingNotes(
  missing: MissingPart[] | undefined,
  pieces: { label?: string }[],
  shownNames: string[],
  max: number
): string[] {
  if (!missing) {
    return [];
  }

  const notes: string[] = [];

  for (const part of missing) {
    const shownName = shownNameMap[part.name];
    if (!shownName) {
      continue;
    }

    const reasonMap = reasonText[part.reason];
    if (!reasonMap) {
      continue;
    }

    const text = reasonMap[part.name];
    if (!text) {
      continue;
    }

    const isShown =
      pieces.some((piece) => piece.label === part.name) ||
      shownNames.includes(shownName);

    if (isShown) {
      continue;
    }

    const sentence = `No ${shownName}: ${text.replace("{max}", String(max))}`;
    notes.push(sentence);
  }

  return notes;
}
