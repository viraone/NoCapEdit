/** Safety gate for chat plans: never post, export, or schedule unless asked in words. */

const POST_NEG = /\b(?:don'?t|do\s+not|never|without|not)\s+(?:actually\s+)?(?:post|share|publish|upload)(?:ing)?\b/i;
const POST_NON_ACTION =
  /\b(?:ready\s+to\s+post|for\s+posting|before\s+posting|to\s+post\s+later|should\s+i\s+post|words\s+to\s+post|caption\s+to\s+post|schedule\b[^.?!]*\bpost)\b/gi;
const POST_WORD = /\b(?:post|share|publish|upload)\b|\bput\s+(?:it|this)\s+on\s+(?:instagram|tiktok|ig)\b/i;

const EXPORT_NEG = /\b(?:don'?t|do\s+not|never|without|not)\s+(?:actually\s+)?(?:export|render|download)(?:ing)?\b/i;
const EXPORT_WORD = /\b(?:export|render|download)\b|\bsave\s+(?:the\s+)?(?:video|file|mp4)\b/i;

const SCHEDULE_NEG = /\b(?:don'?t|do\s+not|never|without|not)\s+(?:actually\s+)?schedul(?:e|ing)\b/i;
const SCHEDULE_WORD = /\bschedule\b|\bpost\s+(?:it|this)?\s*(?:later|tomorrow|at\s+\d)/i;

const SPOKEN_POST_EXPLICIT = /\b(?:post|share)\b[^.?!]*\b(?:story|reel)\b[^.?!]*\bnow\b|\b(?:story|reel)\b[^.?!]*\b(?:post|share)\b[^.?!]*\bnow\b/i;

export function askedToPost(askText: string, spoken = false): boolean {
  const text = askText.trim();
  if (!text || POST_NEG.test(text)) return false;
  const cleaned = text.replace(POST_NON_ACTION, "");
  if (spoken) {
    return SPOKEN_POST_EXPLICIT.test(cleaned);
  }
  return POST_WORD.test(cleaned);
}

export function askedToExport(askText: string): boolean {
  const text = askText.trim();
  if (!text || EXPORT_NEG.test(text)) return false;
  return EXPORT_WORD.test(text);
}

export function askedToSchedule(askText: string): boolean {
  const text = askText.trim();
  if (!text || SCHEDULE_NEG.test(text)) return false;
  return SCHEDULE_WORD.test(text);
}

export function guardOutbound(
  raw: unknown[],
  askText: string,
  opts: { spoken?: boolean } = {},
): { allowed: unknown[]; refused: string[] } {
  const allowed: unknown[] = [];
  const refused: string[] = [];
  const spoken = Boolean(opts.spoken);
  const otherCount = raw.filter(
    (item) => item && typeof item === "object" && (item as Record<string, unknown>).type !== "post_story" && (item as Record<string, unknown>).type !== "post_reel",
  ).length;

  for (const item of raw) {
    if (!item || typeof item !== "object") {
      allowed.push(item);
      continue;
    }
    const e = item as Record<string, unknown>;
    if (e.type === "post_story" || e.type === "post_reel") {
      if (!askedToPost(askText, spoken)) {
        refused.push(
          spoken
            ? "To avoid posting by mistake from voice, say clearly to post a Story or Reel now, or type it."
            : "I will not post this unless you ask me to post it.",
        );
        continue;
      }
      if (otherCount > 0) {
        refused.push("Posting runs on its own after you check the edits. Apply the edits first, then ask to post.");
        continue;
      }
    } else if (e.type === "export_video") {
      if (!askedToExport(askText)) {
        refused.push("I will not export the video unless you ask me to export it.");
        continue;
      }
    } else if (e.type === "open" && String(e.what ?? "").toLowerCase().trim() === "schedule") {
      if (!askedToSchedule(askText)) {
        refused.push("I will not open scheduling unless you ask to schedule it.");
        continue;
      }
    }
    allowed.push(item);
  }
  return { allowed, refused };
}
