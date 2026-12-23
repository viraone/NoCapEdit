import { askedLength } from "@/lib/chat/askedLength";

interface KeepPartsResult {
  type: "keep_parts";
  parts: string[];
  leave_out: string[];
  asked_length?: number;
}

function stripLine(line: string): string {
  let s = line.trimStart();
  // Remove one leading bullet
  const bulletMatch = s.match(/^[-–•*]\s+/);
  if (bulletMatch) {
    s = s.slice(bulletMatch[0].length);
  } else {
    // Remove one leading number with "." or ")"
    const numMatch = s.match(/^\d+[.)]\s+/);
    if (numMatch) {
      s = s.slice(numMatch[0].length);
    }
  }
  return s.trim();
}

function extractParts(text: string): string[] {
  const arrowSplit = text.split(/->|=>|→|➜|⟶/);
  const parts: string[] = [];
  for (let item of arrowSplit) {
    item = item.trim();
    if (item.endsWith(".")) {
      item = item.slice(0, -1);
    }
    item = item.trim();
    if (item.length === 0) {
      continue;
    }
    if (item.length > 200) {
      item = item.slice(0, 200);
    }
    parts.push(item);
  }
  return parts;
}

function hasTimeRange(item: string): boolean {
  return /\d{1,2}:\d{2}\s*(?:-|–|—|to)\s*\d{1,2}:\d{2}/.test(item);
}

function extractLeaveOut(lines: string[]): string[] {
  const prefixes = [
    "Remove ",
    "Cut out ",
    "Cut ",
    "Skip ",
    "Delete ",
    "Drop ",
  ];
  const stopChars = [" completely", "—", " - ", ",", ".", "(", ";", ":"];
  const results: string[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const stripped = stripLine(line);
    let matchedPrefix: string | null = null;
    for (const prefix of prefixes) {
      if (stripped.toLowerCase().startsWith(prefix.toLowerCase())) {
        matchedPrefix = prefix;
        break;
      }
    }
    if (!matchedPrefix) {
      continue;
    }
    let text = stripped.slice(matchedPrefix.length);
    // Stop before the first stop char
    let stopIndex = text.length;
    for (const stop of stopChars) {
      const idx = text.indexOf(stop);
      if (idx !== -1 && idx < stopIndex) {
        stopIndex = idx;
      }
    }
    text = text.slice(0, stopIndex).trim();
    if (text.length < 3) {
      continue;
    }
    if (/^\d/.test(text)) {
      continue;
    }
    if (text.length > 80) {
      text = text.slice(0, 80);
    }
    if (!seen.has(text)) {
      seen.add(text);
      results.push(text);
      if (results.length >= 8) {
        break;
      }
    }
  }
  return results;
}

export function keepListFromAsk(
  message: string
): KeepPartsResult | null {
  const lines = message.split("\n");
  let keepLineIndex = -1;
  let keepLineText = "";

  for (let i = 0; i < lines.length; i++) {
    const stripped = stripLine(lines[i]);
    if (/^keep\b[^:]{0,30}:/i.test(stripped)) {
      keepLineIndex = i;
      keepLineText = stripped;
      break;
    }
  }

  if (keepLineIndex === -1) {
    return null;
  }

  const colonIndex = keepLineText.indexOf(":");
  const listText = keepLineText.slice(colonIndex + 1);
  let parts = extractParts(listText);

  if (parts.length < 2) {
    return null;
  }

  if (parts.every(hasTimeRange)) {
    return null;
  }

  if (parts.length > 12) {
    parts = parts.slice(0, 12);
  }

  const leave_out = extractLeaveOut(lines);

  const result: KeepPartsResult = {
    type: "keep_parts",
    parts,
    leave_out,
  };

  const asked = askedLength(message);
  if (asked) {
    result.asked_length = asked.max;
  }

  return result;
}
