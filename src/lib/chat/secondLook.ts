import { splitReply } from "@/lib/chat/splitReply";

export const SECOND_LOOK_TEXT: string =
  "Check your plan against my message above. Reply with ONLY a changes block that holds the requests you left out and can do: how the captions look, how many words they show, where they sit, how the voice sounds, the video shape, music, and words on screen if your plan has none. Do not cut, trim, keep, move or remove anything, and do not repeat a request already in your plan. If nothing is missing, send an empty list.";

const ALLOWED_TYPES = new Set([
  "caption_size",
  "regroup_captions",
  "caption_place",
  "caption_look",
  "caption_color",
  "caption_options",
  "voice_loud",
  "clean_noise",
  "format",
  "add_music",
  "add_text",
]);

export function extraRequests(more: unknown[], planned: unknown[]): unknown[] {
  const plannedTypes = new Set<string>();
  for (const p of planned) {
    if (p && typeof p === "object" && typeof (p as Record<string, unknown>).type === "string") {
      plannedTypes.add((p as Record<string, unknown>).type as string);
    }
  }

  const seenTypes = new Set<string>();
  const result: unknown[] = [];

  for (const item of more) {
    if (!item || typeof item !== "object") {
      continue;
    }
    const obj = item as Record<string, unknown>;
    const type = obj.type;
    if (typeof type !== "string") {
      continue;
    }
    if (!ALLOWED_TYPES.has(type)) {
      continue;
    }
    if ("piece" in obj) {
      continue;
    }
    if (plannedTypes.has(type)) {
      continue;
    }
    if (type === "add_text" && (plannedTypes.has("add_text") || plannedTypes.has("add_title"))) {
      continue;
    }
    if (seenTypes.has(type)) {
      continue;
    }
    seenTypes.add(type);
    result.push(item);
  }

  return result;
}

export async function secondLook<P extends { steps: { summary: string }[] }>(input: {
  reply: string;
  turns: { role: "you" | "ai"; text: string }[];
  planned: unknown[];
  steps: { summary: string }[];
  ask: (turns: { role: "you" | "ai"; text: string }[]) => Promise<{ reply: string }>;
  plan: (raw: unknown[]) => P;
}): Promise<{ raw: unknown[]; plan: P; added: string[] } | null> {
  try {
    const askTurns = [
      ...input.turns,
      { role: "ai" as const, text: input.reply },
      { role: "you" as const, text: SECOND_LOOK_TEXT },
    ];
    const answer = await input.ask(askTurns);
    const split = splitReply(answer.reply);
    const requests = split.raw;
    const extra = extraRequests(requests, input.planned);
    if (extra.length === 0) {
      return null;
    }
    const raw = [...input.planned, ...extra];
    const next = input.plan(raw);
    const nextSummaries = new Set(next.steps.map((s) => s.summary));
    for (const step of input.steps) {
      if (!nextSummaries.has(step.summary)) {
        return null;
      }
    }
    const added = next.steps
      .map((s) => s.summary)
      .filter((summary) => !input.steps.some((s) => s.summary === summary));
    if (added.length === 0) {
      return null;
    }
    return { raw, plan: next, added };
  } catch {
    return null;
  }
}
