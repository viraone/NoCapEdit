export function findWords(text: string, from: string): number {
  if (!from) return -1;
  const lowerText = text.toLowerCase();
  const lowerFrom = from.toLowerCase();
  let idx = lowerText.indexOf(lowerFrom);
  while (idx !== -1) {
    const beforeOk = idx === 0 || !/[\p{L}\p{N}]/u.test(text[idx - 1]);
    const afterIdx = idx + from.length;
    const afterOk = afterIdx >= text.length || !/[\p{L}\p{N}]/u.test(text[afterIdx]);
    const fromStartsPunct = !/[\p{L}\p{N}]/u.test(from[0]);
    const fromEndsPunct = !/[\p{L}\p{N}]/u.test(from[from.length - 1]);
    if ((beforeOk || fromStartsPunct) && (afterOk || fromEndsPunct)) {
      return idx;
    }
    idx = lowerText.indexOf(lowerFrom, idx + 1);
  }
  return -1;
}
