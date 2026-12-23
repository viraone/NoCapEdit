import type { DesktopChatBridge, ChatAnswer, CoachAnswer, CoverAnswer, PackageAnswer, ShotAnswer, MissedAsk, MissedAnswer, PartsAsk, PartsAnswer } from "@/lib/chat/chatBridge";
import { askCompany } from "@/lib/ai/keyCalls";
import { loadKey, allowPictures } from "@/lib/ai/userKey";
import { companyById } from "@/lib/ai/keyProviders";
import { modelSees, pictureModel } from "@/lib/ai/modelMemory";
import type { CompanyId, AiMessage } from "@/lib/ai/keyProviders";
import type { Fetcher } from "@/lib/ai/keyCalls";
import { CHAT_MAX_TOKENS, validChatAsk, chatMessages, chatReply } from "../../../desktop/lib/reelChat.mjs";
import { isTikTokFacts } from "../../../desktop/lib/tiktokCoach.mjs";
import { validHookAsk, hookMessages, parseHookReply } from "../../../desktop/lib/hookCoach.mjs";
import { validCoverAsk, coverMessages, parseCoverReply } from "../../../desktop/lib/coverPick.mjs";
import { validPackageAsk, packageMessages, parsePackageReply } from "../../../desktop/lib/postPackage.mjs";
import { validShotAsk, shotMessages, parseShotReply } from "../../../desktop/lib/insightsShot.mjs";
import { validMissedAsk, missedMessages, parseMissed, MISSED_MAX_TOKENS } from "../../../desktop/lib/missedAsks.mjs";
import { validPartsAsk, partsMessages, trimMessages, parsePartsReply, PARTS_MAX_TOKENS } from "../../../desktop/lib/keepPartsAi.mjs";

export const NO_KEY = "Add your AI key first (the key button at the top of the chat).";

export const WORDS_ONLY_MODEL = "This model reads words only. Pick one that sees pictures.";

function stripSchedule(text: string): { text: string; removed: boolean } {
  const out = text.replace(/```schedule[\s\S]*?(```|$)/g, "");
  return { text: out.trim(), removed: out !== text };
}

type PictureAsk = { facts: string; measures: string; frames: { time: number; jpeg: string }[] };
type CoverAsk = { facts: string; frames: { time: number; jpeg: string }[] };
type ShotAsk = { jpegs: string[] };

type PictureKind = "coach" | "coverPick" | "insights";

async function runPicture<T>(
  kind: PictureKind,
  ask: PictureAsk | CoverAsk | ShotAsk,
  deps: { askPictures: (company: CompanyId) => Promise<boolean>; fetcher?: Fetcher },
): Promise<{ ok: true; reply: T; by: string } | { ok: false; why: string }> {
  const saved = loadKey();
  if (!saved) return { ok: false, why: NO_KEY };
  const company = companyById(saved.company);
  if (!company || !company.pictures) {
    return { ok: false, why: `${company ? company.name : "This company"} reads words only. Pick another company in the AI key window to check pictures.` };
  }
  const model = saved.company === "openrouter" ? (pictureModel() ?? saved.model) : saved.model;
  if (saved.company === "openrouter" && modelSees(model) === false) {
    return { ok: false, why: WORDS_ONLY_MODEL };
  }
  const valid = kind === "coach" ? validHookAsk(ask) : kind === "coverPick" ? validCoverAsk(ask) : validShotAsk(ask);
  if (!valid) return { ok: false, why: "The pictures could not be sent." };
  if (!saved.pictures) {
    const yes = await deps.askPictures(saved.company);
    if (!yes) return { ok: false, why: "No pictures were sent. You can allow them in the AI key window." };
    if (!allowPictures(saved.company)) return { ok: false, why: "The AI key changed, so nothing was sent." };
  }
  const fresh = loadKey();
  if (!fresh || fresh.company !== saved.company || !fresh.pictures) {
    return { ok: false, why: "The AI key changed, so nothing was sent." };
  }
  const by = `${company.name} (your key)`;
  let messages: AiMessage[];
  const requestKey = { ...fresh, model };
  if (kind === "coach") {
    messages = hookMessages(ask as Parameters<typeof hookMessages>[0]) as unknown as AiMessage[];
  } else if (kind === "coverPick") {
    messages = coverMessages(ask as Parameters<typeof coverMessages>[0]) as unknown as AiMessage[];
  } else {
    messages = shotMessages(ask as Parameters<typeof shotMessages>[0]) as unknown as AiMessage[];
  }
  const temp = kind === "coach" ? 0.3 : kind === "coverPick" ? 0.2 : 0;
  const maxTokens = kind === "coach" ? 1400 : kind === "coverPick" ? 700 : 400;
  let text: string;
  try {
    text = await askCompany(requestKey, { messages, temperature: temp, maxTokens }, 120000, deps.fetcher);
  } catch (e) {
    return { ok: false, why: e instanceof Error ? e.message : String(e) };
  }
  const parsed = kind === "coach"
    ? parseHookReply(text)
    : kind === "coverPick"
      ? parseCoverReply(text, (ask as CoverAsk).frames.length)
      : parseShotReply(text);
  if (!parsed) return { ok: false, why: `${company.name}'s answer could not be read.` };
  return { ok: true, reply: parsed as T, by };
}

export function webBridge(deps: { askPictures: (company: CompanyId) => Promise<boolean>; fetcher?: Fetcher }): Required<Omit<DesktopChatBridge, "watch" | "bestPart" | "product" | "partLines">> {
  return {
    async chat(ask): Promise<ChatAnswer> {
      const saved = loadKey();
      if (!saved) throw new Error(NO_KEY);
      if (!validChatAsk(ask)) throw new Error("That message could not be sent. Make it shorter and try again.");
      const company = companyById(saved.company);
      const by = `${company ? company.name : "This company"} (your key)`;
      const messages = chatMessages(ask as Parameters<typeof chatMessages>[0]) as unknown as AiMessage[];
      messages[0].content += "\n\nThis is the website version of the editor: scheduling and posting are not available here. Never add a schedule block. If asked to schedule or post, say that needs the NoCap Edit desktop app.";
      let text: string;
      try {
        text = await askCompany(saved, { messages, temperature: 0.7, maxTokens: CHAT_MAX_TOKENS }, 90000, deps.fetcher);
      } catch (e) {
        throw new Error(e instanceof Error ? e.message : String(e));
      }
      const stripped = stripSchedule(text);
      const reply = chatReply(stripped.text, isTikTokFacts(ask.facts));
      if (!reply) {
        throw new Error(stripped.removed ? "Scheduling needs the NoCap Edit desktop app." : `${company?.name ?? "This company"} sent an empty answer.`);
      }
      return { reply, by };
    },
    async missed(ask: MissedAsk): Promise<MissedAnswer> {
      const saved = loadKey();
      if (!saved) throw new Error(NO_KEY);
      if (!validMissedAsk(ask)) throw new Error("That list could not be made.");
      const company = companyById(saved.company);
      const by = `${company ? company.name : "This company"} (your key)`;
      const messages = missedMessages(ask.message, ask.steps, ask.refused) as unknown as AiMessage[];
      const text = await askCompany(saved, { messages, temperature: 0.2, maxTokens: MISSED_MAX_TOKENS }, 60000, deps.fetcher);
      const items = parseMissed(text);
      if (!items) throw new Error("The list could not be read.");
      return { items, by };
    },
    async parts(ask: PartsAsk): Promise<PartsAnswer> {
      const saved = loadKey();
      if (!saved) throw new Error(NO_KEY);
      if (!validPartsAsk(ask)) throw new Error("Those parts could not be looked for.");
      const company = companyById(saved.company);
      const by = `${company ? company.name : "This company"} (your key)`;
      const messages = (ask.again ? trimMessages(ask) : partsMessages(ask)) as unknown as AiMessage[];
      const text = await askCompany(saved, { messages, temperature: 0.2, maxTokens: PARTS_MAX_TOKENS }, 60000, deps.fetcher);
      const found = parsePartsReply(text, ask.parts.length, ask.sentences.length);
      if (!found) throw new Error("The parts could not be read.");
      return { picks: found.picks, none: found.none, by };
    },
    coach(ask): Promise<CoachAnswer> {
      return runPicture("coach", ask, deps);
    },
    coverPick(ask): Promise<CoverAnswer> {
      return runPicture("coverPick", ask, deps);
    },
    insights(ask): Promise<ShotAnswer> {
      return runPicture("insights", ask, deps);
    },
    async postPackage(ask): Promise<PackageAnswer> {
      const saved = loadKey();
      if (!saved) return { ok: false, why: NO_KEY };
      if (!validPackageAsk(ask)) return { ok: false, why: "That could not be sent." };
      const company = companyById(saved.company);
      const by = `${company ? company.name : "This company"} (your key)`;
      const messages = packageMessages(ask as Parameters<typeof packageMessages>[0]) as unknown as AiMessage[];
      let text: string;
      try {
        text = await askCompany(saved, { messages, temperature: 0.6, maxTokens: 700 }, 90000, deps.fetcher);
      } catch (e) {
        return { ok: false, why: e instanceof Error ? e.message : String(e) };
      }
      const parsed = parsePackageReply(text);
      if (!parsed) return { ok: false, why: `${company ? company.name : "This company"}'s answer could not be read.` };
      return { ok: true, reply: parsed, by };
    },
  };
}
