import { brokenRules } from "./ruleCheck";

export function noneNote(
  name: string,
  index: number,
  judged: { start: number; end: number; words: string }[] | undefined,
  pieces: { start: number; end: number }[],
  names: string[]
): string {
  const does = (job: string): string => {
    if (job === "Opening") {
      return "works as an Opening";
    }
    if (job === "How it works") {
      return "explains how it works";
    }
    if (job === "Proof") {
      return "states a result";
    }
    if (job === "Ending") {
      return "gives a verdict";
    }
    return "does this job";
  };

  const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }): boolean => {
    return Math.min(a.end, b.end) - Math.max(a.start, b.start) > 0.6;
  };

  if (judged === undefined) {
    return "No other choice was found.";
  }

  if (judged.length === 0) {
    return `This video has no line that ${does(name)}.`;
  }

  const validLines = judged.filter((line) => {
    const broken = brokenRules(
      {
        words: line.words,
        seconds: line.end - line.start,
        label: name,
        start: line.start,
        end: line.end,
      },
      ["long"],
      judged
    );
    return broken.length === 0;
  });

  for (const line of validLines) {
    for (let j = 0; j < pieces.length; j++) {
      if (j !== index && overlaps(line, pieces[j])) {
        return `A line for this is already in your ${names[j]}: “${line.words}”`;
      }
    }
  }

  return `No other line in this video ${does(name)}.`;
}
