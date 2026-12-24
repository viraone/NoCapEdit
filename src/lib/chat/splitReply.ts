import { properFence } from "./planFence";

export function splitReply(reply: string): { text: string; raw: unknown[]; broken: boolean } {
  const processedReply = properFence(reply);
  const fence = /```(changes|json)\s*\n([\s\S]*?)\n```/g;
  let raw: unknown[] = [];
  let broken = false;
  const text = processedReply.replace(fence, (match, lang: string, body: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      parsed = undefined;
    }
    const isChangesArray =
      Array.isArray(parsed) &&
      parsed.every((item) => item !== null && typeof item === "object" && typeof (item as { type?: unknown }).type === "string");
    if (lang === "changes") {
      if (isChangesArray) {
        raw = parsed as unknown[];
      } else {
        broken = true;
      }
      return "";
    }
    if (isChangesArray) {
      raw = parsed as unknown[];
      return "";
    }
    return match;
  });
  return { text: text.trim(), raw, broken };
}
