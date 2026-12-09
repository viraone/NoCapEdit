/**
 * Quick-reply chips and chat text for a single coach suggestion.
 */

export function replyChips(fix: string): string[] {
  const chips: string[] = [];

  const secondsMatch = fix.match(/(\d+(?:\.\d+)?)\s*s\b/);
  if (secondsMatch) {
    chips.push(`Why ${secondsMatch[1]} s?`);
  }

  if (/\b(cut|trim|start|begin|begins|opening|intro)\b/i.test(fix)) {
    chips.push("Keep my intro");
    chips.push("Cut less");
  }

  chips.push("Skip this one");
  return chips;
}

export function buildReplyText(fix: string, reply: string): string {
  const trimmed = reply.trim().slice(0, 500);
  if (!trimmed) return "";
  return `About this suggestion: "${fix}"\n${trimmed}`;
}
