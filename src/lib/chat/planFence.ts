function isRequestList(body: string): boolean {
  try {
    const list = JSON.parse(body);
    return Array.isArray(list) && list.length > 0 && list.every((e) => typeof e?.type === "string");
  } catch {
    return false;
  }
}

export function properFence(reply: string): string {
  if (/```(changes|json)/i.test(reply)) {
    return reply;
  }

  // A block with no word after the backticks still makes the card when it holds a list of requests.
  const bare = /^```[ \t]*\n(\[[\s\S]*?\])[ \t]*\n```[ \t]*$/m.exec(reply);
  if (bare && isRequestList(bare[1])) {
    return reply.replace(bare[0], () => `\`\`\`changes\n${bare[1]}\n\`\`\``);
  }

  const lines = reply.split("\n");
  const markerRegex = /^\s*`{1,2}\s*changes\s*`{0,2}\s*$/i;
  const closingRegex = /^\s*`{1,3}\s*$/;

  let markerIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (markerRegex.test(lines[i])) {
      markerIndex = i;
      break;
    }
  }

  if (markerIndex === -1) {
    return reply;
  }

  const afterMarker = lines.slice(markerIndex + 1).join("\n");
  if (!afterMarker.trimStart().startsWith("[")) {
    return reply;
  }

  let closingLineIndex = -1;
  for (let i = markerIndex + 1; i < lines.length; i++) {
    if (closingRegex.test(lines[i])) {
      closingLineIndex = i;
      break;
    }
  }

  let body: string;
  let textAfter: string;

  if (closingLineIndex !== -1) {
    body = lines.slice(markerIndex + 1, closingLineIndex).join("\n");
    textAfter = lines.slice(closingLineIndex + 1).join("\n");
  } else {
    const lastBracketIndex = reply.lastIndexOf("]");
    if (lastBracketIndex === -1) {
      return reply;
    }
    body = reply.slice(reply.indexOf("[", reply.indexOf(lines[markerIndex]) + lines[markerIndex].length), lastBracketIndex + 1);
    textAfter = reply.slice(lastBracketIndex + 1);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return reply;
  }

  if (!Array.isArray(parsed)) {
    return reply;
  }

  const textBefore = lines.slice(0, markerIndex).join("\n");
  const fence = "`".repeat(3);
  const newBlock = `${fence}changes\n${body.trim()}\n${fence}`;
  
  return textBefore + newBlock + textAfter;
}
