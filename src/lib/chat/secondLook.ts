import { splitReply } from "@/lib/chat/splitReply";

export const SECOND_LOOK_TEXT: string =
  "Check your plan against my message above. Reply with ONLY a changes block that holds the requests you left out and can do: how the captions look, how many words they show, where they sit, how the voice sounds, the video shape, framing a stretch of the video, music, removing filler words and pauses, and words on screen if your plan has none. Removing filler words (cut_fillers) and long pauses (tighten_pauses) belongs here only if my message asked for it. finish_sentence belongs here if my message asked to start cleanly on the sentence, keep the full sentence and not drop words (with the time they named), or let the last line finish, and your plan has no step for it. Go only by my LAST message: never bring back a request from an earlier message (music, voice, the video shape, captions). A 16:9 picture shown whole inside a vertical video (letterbox, fit to width, no cropping) is framing, never a change of the video shape. Do not send any other cut, trim, keep, move or remove, and do not repeat a request already in your plan. If nothing is missing, send an empty list.";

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
  "frame_fit",
  "add_music",
  "add_text",
  "add_title",
  "cut_fillers",
  "tighten_pauses",
  "finish_sentence",
]);

export function extraRequests(more: unknown[], planned: unknown[]): unknown[] {
  const plannedTypes = new Set<string>();
  const plannedFrameFits = new Set<string>();
  const plannedFinishSentences = new Set<string>();
  let plannedWholeFrameFit = false;
  for (const p of planned) {
    if (p && typeof p === "object" && typeof (p as Record<string, unknown>).type === "string") {
      const obj = p as Record<string, unknown>;
      const type = obj.type as string;
      plannedTypes.add(type);
      if (type === "frame_fit" && typeof obj.from === "string" && typeof obj.to === "string") {
        plannedFrameFits.add(`${obj.from}|${obj.to}`);
      }
      if (type === "frame_fit" && obj.mode === "whole" && obj.from === undefined && obj.to === undefined) {
        plannedWholeFrameFit = true;
      }
      if (type === "finish_sentence" && (typeof obj.at === "string" || typeof obj.at === "number")) {
        plannedFinishSentences.add(String(obj.at));
      }
    }
  }

  const seenTypes = new Set<string>();
  const seenFrameFits = new Set<string>();
  const seenFinishSentences = new Set<string>();
  const seenTextWords = new Set<string>();
  let seenTextCount = 0;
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
    if (type === "frame_fit") {
      if (plannedWholeFrameFit) {
        continue;
      }
      if (typeof obj.from === "string" && typeof obj.to === "string") {
        const key = `${obj.from}|${obj.to}`;
        if (plannedFrameFits.has(key) || seenFrameFits.has(key)) {
          continue;
        }
        seenFrameFits.add(key);
        result.push(item);
        continue;
      }
      if (obj.mode === "whole") {
        if (plannedTypes.has("frame_fit") || seenTypes.has("frame_fit")) {
          continue;
        }
        seenTypes.add("frame_fit");
        result.push(item);
        continue;
      }
      continue;
    }
    if (type === "finish_sentence") {
      if (typeof obj.at !== "string" && typeof obj.at !== "number") {
        continue;
      }
      const key = String(obj.at);
      if (plannedFinishSentences.has(key) || seenFinishSentences.has(key)) {
        continue;
      }
      seenFinishSentences.add(key);
      result.push(item);
      continue;
    }
    if (plannedTypes.has(type)) {
      continue;
    }
    if (type === "add_text" && (plannedTypes.has("add_text") || plannedTypes.has("add_title"))) {
      continue;
    }
    if (type === "add_title" && (plannedTypes.has("add_text") || plannedTypes.has("add_title"))) {
      continue;
    }
    if (type === "add_text") {
      const words = typeof obj.words === "string" ? obj.words.trim().toLowerCase() : "";
      if (seenTextWords.has(words)) {
        continue;
      }
      if (seenTextCount >= 3) {
        continue;
      }
      seenTextWords.add(words);
      seenTextCount++;
      result.push(item);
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
