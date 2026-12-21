import { statesResult } from "./statesResult";

export function displayName(label: string | undefined, words: string, isFirst: boolean, isLast: boolean): string {
  if (isFirst) return "Opening";
  if (isLast) {
    if (label === "Worry") return "Worry";
    if (label === "Proof") return "Proof";
    return "Ending";
  }
  if (label === "Why") return "How it works";
  if (label === "Proof" || label === "Ending" || label === "Worry") return label;

  if (statesResult(words)) return "Proof";
  return "Extra piece";
}

export function pieceNames(pieces: { words: string; label?: string }[], order: number[]): string[] {
  const names: string[] = new Array(pieces.length);
  for (let i = 0; i < order.length; i++) {
    const idx = order[i];
    const piece = pieces[idx];
    const isFirst = i === 0;
    const isLast = i === order.length - 1;
    names[idx] = displayName(piece.label, piece.words, isFirst, isLast);
  }
  return names;
}
