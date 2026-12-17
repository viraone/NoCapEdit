export function parseCutFirst(text: string): { seconds: number; min: number; max: number } | null {
  if (!text.toLowerCase().startsWith("cut it down first")) {
    return null;
  }

  const secondsMatch = text.match(/(\d+(?:\.\d+)?)s\s+long/);
  if (!secondsMatch) {
    return null;
  }

  const goalMatch = text.match(/aim for (\d+) to (\d+)/);
  if (!goalMatch) {
    return null;
  }

  return {
    seconds: parseFloat(secondsMatch[1]),
    min: parseInt(goalMatch[1], 10),
    max: parseInt(goalMatch[2], 10),
  };
}
