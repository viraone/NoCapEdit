import { askCompany } from "@/lib/ai/keyCalls";
import type { Fetcher } from "@/lib/ai/keyCalls";
import { loadKey } from "@/lib/ai/userKey";
import { companyById } from "@/lib/ai/keyProviders";
import type { AiMessage } from "@/lib/ai/keyProviders";
import { validTitleAsk, titleMessages, titlesFromReply } from "../../../desktop/lib/clipTitles.mjs";
import { validHookAsk, hookMessages, hookFromReply } from "../../../desktop/lib/hookAi.mjs";

const MAX_TEXT = 1500;

function cut(text: string): string {
  return text.length > MAX_TEXT ? text.slice(0, MAX_TEXT) : text;
}

function clampSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return 0;
  if (seconds < 0) return 0;
  if (seconds > 120) return 120;
  return seconds;
}

export function webRecapAi(deps?: { fetcher?: Fetcher }) {
  return {
    async titles(texts: string[]): Promise<{ titles: string[]; by: string }> {
      const saved = loadKey();
      if (!saved) throw new Error("Add your AI key first.");
      const cutTexts = texts.map(cut);
      if (!validTitleAsk(cutTexts)) throw new Error("There are no words to send.");
      const company = companyById(saved.company);
      const by = company ? company.name : saved.company;
      const messages = titleMessages(cutTexts) as unknown as AiMessage[];
      let text: string;
      try {
        text = await askCompany(saved, { messages, temperature: 0.6, maxTokens: 1500 }, 90000, deps?.fetcher);
      } catch (e) {
        throw e instanceof Error ? e : new Error(String(e));
      }
      const parsed = titlesFromReply(text, cutTexts.length);
      if (!parsed) throw new Error(`${by}'s answer could not be used.`);
      return { titles: parsed, by };
    },
    async hook(moments: { text: string; seconds: number }[]): Promise<{ lines: string[]; open: number | null; why: string; by: string }> {
      const saved = loadKey();
      if (!saved) throw new Error("Add your AI key first.");
      const cutMoments = moments.map((m) => ({ text: cut(m.text), seconds: clampSeconds(m.seconds) }));
      if (!validHookAsk(cutMoments)) throw new Error("There are no words to send.");
      const company = companyById(saved.company);
      const by = company ? company.name : saved.company;
      const messages = hookMessages(cutMoments) as unknown as AiMessage[];
      let text: string;
      try {
        text = await askCompany(saved, { messages, temperature: 0.9, maxTokens: 1500 }, 90000, deps?.fetcher);
      } catch (e) {
        throw e instanceof Error ? e : new Error(String(e));
      }
      const parsed = hookFromReply(text, cutMoments.length);
      if (!parsed) throw new Error(`${by}'s answer could not be used.`);
      return { lines: parsed.lines, open: parsed.open, why: parsed.why, by };
    },
  };
}
