import { webBridge } from "@/lib/ai/webBridge";
import { useKeyUi } from "@/lib/ai/keyUiStore";
import { loadKey } from "@/lib/ai/userKey";
import { companyById } from "@/lib/ai/keyProviders";
import { loadChatEngine } from "@/lib/chat/chatEngine";
import type { Scene, Watched } from "@/lib/coach/watchVideo";
import type { ProductSight } from "@/lib/coach/productFix";

export interface ChatTurn {
  role: "you" | "ai";
  text: string;
}

export type ChatAnswer = { reply: string; by: string };

export type CoachFace = "close" | "small" | "none";
export type CoachReply = { faces: { time: number; face: CoachFace }[]; sees: string; why: string; fixes: string[]; banners: { text: string; why: string }[]; dropped?: { fix: string; why: string }[] };
export type CoachAsk = { facts: string; measures: string; frames: { time: number; jpeg: string }[] };
export type CoachAnswer = { ok: true; by: string; reply: CoachReply } | { ok: false; why: string };

export interface CoverReply { best: number; why: string; titles: string[]; watermarks: string }
export type CoverAnswer = { ok: true; by: string; reply: CoverReply } | { ok: false; why: string }

export interface PackageReply { caption: string; hashtags: string[]; firstComment: string; sendReason: string }
export interface PostCheck { ran: boolean; changes: { field: string; was: string; why: string }[]; warnings: string[] }
export type PackageAnswer = { ok: true; by: string; reply: PackageReply; check?: PostCheck } | { ok: false; why: string }

export interface ShotReply { views: string; reach: string; avgWatch: string; skip: string; likes: string; comments: string; sends: string; saves: string; follows: string }
export type ShotAnswer = { ok: true; by: string; reply: ShotReply } | { ok: false; why: string }

export interface WatchAsk { duration: number; transcript: string; frames: { time: number; jpeg: string }[] }
export type WatchAnswer = { ok: true; by: string; reply: Watched } | { ok: false; why: string };

export type ProductAnswer = { ok: true; reply: ProductSight; by: string } | { ok: false; why: string };

export type BestPartAsk = { lines: { start: number; end: number; text: string; words?: { start: number; end: number; text: string }[] }[]; min: number; max: number; about: string; approved?: { label: string; seconds: number; words: string }[]; scenes?: Scene[]; rulesOff?: string[] };
export interface CutPieceInfo { start: number; end: number; words: string; label?: string; closest?: string; cuts?: { start: number; end: number }[] }
export interface CutCheck { id: string; label: string; state: "pass" | "check" | "fail" | "notChecked"; note: string }
export type PartLine = { start: number; end: number; words: string };
export type PartLines = Partial<Record<"Opening" | "How it works" | "Proof" | "Ending", PartLine[]>>;
export type BestPart = { start: number; end: number; why: string; words: string; pieces: CutPieceInfo[]; checks: CutCheck[]; screenWords?: string; missing?: { name: string; reason: string }[]; partLines?: PartLines; /** The steps the coach took to reach this pick (the same lines as coach.log), for the chat to explain it. */ notes?: string[] };
export type BestPartAnswer = { ok: true; by: string; reply: BestPart } | { ok: false; why: string };

export interface MissedItem { asked: string; why: string }
export interface MissedAsk { message: string; steps: string[]; refused?: string[] }
export interface MissedAnswer { items: MissedItem[]; by: string }

export interface PartsSentence { n: number; start: number; end: number; text: string }
export interface PartsPick { part: number; first: number; last: number }
export interface PartsAsk { sentences: PartsSentence[]; parts: string[]; leaveOut: string[]; target?: number; again?: { picks: PartsPick[]; total: number } }
export interface PartsAnswer { picks: PartsPick[]; none: number[]; by: string }

export interface DesktopChatBridge {
  chat?(ask: { facts: string; turns: ChatTurn[] }, onText?: (textSoFar: string) => void): Promise<ChatAnswer>;
  coach?(ask: CoachAsk): Promise<CoachAnswer>;
  watch?(ask: WatchAsk): Promise<WatchAnswer>;
  product?(ask: { frame: { time: number; jpeg: string }; look?: string }): Promise<ProductAnswer>;
  bestPart?(ask: BestPartAsk): Promise<BestPartAnswer>;
  coverPick?(ask: { facts: string; frames: { time: number; jpeg: string }[] }): Promise<CoverAnswer>;
  postPackage?(ask: { facts: string; voice?: { speaker: "me" | "review"; brand?: string }; seen?: string }): Promise<PackageAnswer>;
  insights?(ask: { jpegs: string[] }): Promise<ShotAnswer>;
  partLines?(ask: { lines: { start: number; end: number; text: string }[]; off?: string[] }): Promise<{ ok: true; reply: PartLines } | { ok: false; why: string }>;
  missed?(ask: MissedAsk): Promise<MissedAnswer>;
  parts?(ask: PartsAsk): Promise<PartsAnswer>;
}

let cachedWebBridge: DesktopChatBridge | undefined;

function getWebBridge(): DesktopChatBridge {
  if (!cachedWebBridge) {
    cachedWebBridge = webBridge({
      askPictures: (company) => useKeyUi.getState().askPictures(company),
    });
  }
  return cachedWebBridge;
}

function getBridge(): DesktopChatBridge | undefined {
  if (typeof window === "undefined") return undefined;
  if (window.nocapDesktop) {
    return window.nocapDesktop.caption as unknown as DesktopChatBridge | undefined;
  }
  return getWebBridge();
}

export function onWebsite(): boolean {
  return typeof window !== "undefined" && !window.nocapDesktop;
}

export function aiName(): string {
  if (!onWebsite()) return "The Mac Studio";
  const saved = loadKey();
  if (!saved) return "The AI";
  const company = companyById(saved.company);
  return company ? company.name : "The AI";
}

export function chatAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.chat === "function";
}

export function coachAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.coach === "function";
}

export function watchAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.watch === "function";
}

export function productAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.product === "function";
}

export function bestPartAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.bestPart === "function";
}

export function plainError(message: string): string {
  const prefix = "Error invoking remote method 'caption:chat': Error: ";
  if (message.startsWith(prefix)) return message.slice(prefix.length);
  return message;
}

/** `picture`: one pasted picture as a data address, for the newest message (the Mac Studio looks at it). */
export async function askChat(ask: { facts: string; turns: ChatTurn[]; picture?: string }, extra?: { spare?: boolean; hint?: string }, onText?: (textSoFar: string) => void): Promise<ChatAnswer> {
  if (!chatAvailable()) {
    throw new Error("The AI chat only works in the desktop app.");
  }
  const bridge = getBridge()!;
  const payload: { facts: string; turns: ChatTurn[]; picture?: string; spare?: boolean; hint?: string; engine?: "studio" } = { ...ask };
  if (extra?.spare !== undefined) payload.spare = extra.spare;
  if (extra?.hint !== undefined) payload.hint = extra.hint;
  if (loadChatEngine() === "studio") payload.engine = "studio";
  try {
    return await bridge.chat!(payload, onText);
  } catch (e) {
    throw new Error(plainError(e instanceof Error ? e.message : String(e)));
  }
}

export async function askCoach(ask: CoachAsk): Promise<CoachAnswer> {
  if (!coachAvailable()) {
    throw new Error("The picture check needs the desktop app.");
  }
  const bridge = getBridge()!;
  try {
    return await bridge.coach!(ask);
  } catch (e) {
    throw new Error(plainError(e instanceof Error ? e.message : String(e)));
  }
}

export async function askWatch(ask: WatchAsk): Promise<WatchAnswer> {
  if (!watchAvailable()) {
    throw new Error("Watching the video needs the desktop app.");
  }
  const bridge = getBridge()!;
  try {
    return await bridge.watch!(ask);
  } catch (e) {
    throw new Error(plainError(e instanceof Error ? e.message : String(e)));
  }
}

export async function askProduct(frame: { time: number; jpeg: string }): Promise<ProductSight | null> {
  if (!productAvailable()) return null;
  const bridge = getBridge()!;
  try {
    const answer = await bridge.product!({ frame });
    if (answer.ok) return answer.reply;
    return null;
  } catch {
    return null;
  }
}

export async function askBestPart(ask: BestPartAsk): Promise<BestPartAnswer> {
  if (!bestPartAvailable()) {
    throw new Error("Picking the best part needs the desktop app.");
  }
  const bridge = getBridge()!;
  try {
    return await bridge.bestPart!(ask);
  } catch (e) {
    throw new Error(plainError(e instanceof Error ? e.message : String(e)));
  }
}

export function coverPickAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.coverPick === "function";
}

export async function askCoverPick(ask: { facts: string; frames: { time: number; jpeg: string }[] }): Promise<CoverAnswer> {
  if (!coverPickAvailable()) {
    return { ok: false, why: "The cover picker works in the desktop app only." };
  }
  const bridge = getBridge()!;
  try {
    return await bridge.coverPick!(ask);
  } catch {
    return { ok: false, why: "The Mac Studio did not answer." };
  }
}

export function postPackageAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.postPackage === "function";
}

export async function askPostPackage(ask: { facts: string; voice?: { speaker: "me" | "review"; brand?: string }; seen?: string }): Promise<PackageAnswer> {
  if (!postPackageAvailable()) {
    return { ok: false, why: "The post package works in the desktop app only." };
  }
  const bridge = getBridge()!;
  try {
    return await bridge.postPackage!(ask);
  } catch {
    return { ok: false, why: "No answer came back." };
  }
}

export function insightsAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.insights === "function";
}

export async function askInsights(ask: { jpegs: string[] }): Promise<ShotAnswer> {
  if (!insightsAvailable()) {
    return { ok: false, why: "Reading a screenshot works in the desktop app only." };
  }
  const bridge = getBridge()!;
  try {
    return await bridge.insights!(ask);
  } catch {
    return { ok: false, why: "The Mac Studio did not answer." };
  }
}

export async function askMissed(ask: MissedAsk): Promise<MissedAnswer | null> {
  const bridge = getBridge();
  if (!bridge || typeof bridge.missed !== "function") return null;
  const payload = loadChatEngine() === "studio" ? { ...ask, engine: "studio" as const } : ask;
  try {
    const answer = await bridge.missed(payload);
    if (!answer || typeof answer !== "object" || !Array.isArray((answer as MissedAnswer).items)) {
      return null;
    }
    return answer;
  } catch {
    return null;
  }
}

export async function askParts(ask: PartsAsk): Promise<PartsAnswer | null> {
  const bridge = getBridge();
  if (!bridge || typeof bridge.parts !== "function") return null;
  const payload = loadChatEngine() === "studio" ? { ...ask, engine: "studio" as const } : ask;
  try {
    const answer = await bridge.parts(payload);
    if (!answer || typeof answer !== "object" || !Array.isArray((answer as PartsAnswer).picks) || !Array.isArray((answer as PartsAnswer).none)) {
      return null;
    }
    return answer;
  } catch {
    return null;
  }
}
