type Part = "Why" | "Proof" | "Ending";

export const ADD_ANYWAY = "Add this line anyway";

export function partName(part: Part): string {
  if (part === "Why") return "How it works";
  if (part === "Proof") return "Proof";
  return "Ending";
}

export function missingTitle(part: Part): string {
  return `Your short video has no "${partName(part)}" part`;
}

export function missingSentence(part: Part, lacks: string): string {
  const what = part === "Why" ? "explains how it works" : part === "Proof" ? "states a result" : "gives a verdict";
  const first = `Your original video has no line that clearly ${what}.`;
  if (lacks.trim() === "") {
    return `${first} The nearest line is below.`;
  }
  return `${first} The nearest line is below, and it may not do the job (${lacks.trim()}).`;
}

export function missingRank(part: Part): number {
  if (part === "Why") return 1;
  if (part === "Proof") return 2;
  return 3;
}

export function pieceRank(name: string): number {
  if (name === "Opening") return 0;
  if (name === "How it works") return 1;
  if (name === "Proof") return 2;
  if (name === "Ending") return 3;
  return -1;
}

export function missingAfter(part: Part, names: string[]): number {
  const target = missingRank(part);
  let result = -1;
  for (let i = 0; i < names.length; i++) {
    const rank = pieceRank(names[i]);
    if (rank >= 0 && rank < target) {
      result = i;
    }
  }
  return result;
}
