export type TextPart = { text: string; style: "plain" | "bold" | "em" };

/** Splits a reply into plain, bold (**like this**) and emphasised (*like this*) parts. The stars are removed. */
export function boldParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const regex = /\*\*(\S(?:[^*\n]*\S)?)\*\*|\*(\S(?:[^*\n]*\S)?)\*/g;
  let lastIndex = 0;

  for (const match of text.matchAll(regex)) {
    const index = match.index ?? 0;
    const fullMatch = match[0];
    const isBold = match[1] !== undefined;
    const content = isBold ? match[1] : match[2];

    if (index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, index), style: "plain" });
    }

    parts.push({ text: content, style: isBold ? "bold" : "em" });
    lastIndex = index + fullMatch.length;
  }

  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), style: "plain" });
  }

  return parts;
}
