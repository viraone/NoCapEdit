export interface Usual {
  linkUrl: string;
  linkLabel: string;
  linkAt: "top" | "middle" | "bottom";
  mentionText: string;
  highlight: string;
}

export const USUAL_KEY = "nocap.schedule.usual";

export function parseUsual(text: string | null): Usual | null {
  if (text === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
  const obj = parsed as Record<string, unknown>;
  const fields: (keyof Usual)[] = ["linkUrl", "linkLabel", "linkAt", "mentionText", "highlight"];
  for (const f of fields) {
    if (typeof obj[f] !== "string") return null;
  }
  const linkAt = obj.linkAt;
  const safeLinkAt: "top" | "middle" | "bottom" =
    linkAt === "top" || linkAt === "middle" || linkAt === "bottom" ? linkAt : "bottom";
  return {
    linkUrl: obj.linkUrl as string,
    linkLabel: obj.linkLabel as string,
    linkAt: safeLinkAt,
    mentionText: obj.mentionText as string,
    highlight: obj.highlight as string,
  };
}

export function usualSummary(u: Usual): string {
  const parts: string[] = [];
  if (u.linkUrl) parts.push(u.linkLabel || "link");
  const mentionCount = u.mentionText
    .split(/\s+/)
    .filter((w) => w.startsWith("@")).length;
  if (mentionCount > 0) {
    parts.push(mentionCount === 1 ? "1 mention" : `${mentionCount} mentions`);
  }
  if (u.highlight) parts.push(`Highlight \u201c${u.highlight}\u201d`);
  if (parts.length === 0) return "nothing";
  return parts.join(", ");
}
