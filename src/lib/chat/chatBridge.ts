export interface ChatTurn {
  role: "you" | "ai";
  text: string;
}

export type ChatAnswer = { reply: string; by: "Mac Studio" | "DeepSeek" };

export type CoachFace = "close" | "small" | "none";
export type CoachReply = { faces: { time: number; face: CoachFace }[]; sees: string; why: string; fixes: string[]; banners: { text: string; why: string }[] };
export type CoachAsk = { facts: string; measures: string; frames: { time: number; jpeg: string }[] };
export type CoachAnswer = { ok: true; by: string; reply: CoachReply } | { ok: false; why: string };

interface DesktopChatBridge {
  chat?(ask: { facts: string; turns: ChatTurn[] }): Promise<ChatAnswer>;
  coach?(ask: CoachAsk): Promise<CoachAnswer>;
}

function getBridge(): DesktopChatBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return window.nocapDesktop?.caption as unknown as DesktopChatBridge | undefined;
}

export function chatAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.chat === "function";
}

export function coachAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.coach === "function";
}

export function plainError(message: string): string {
  const prefix = "Error invoking remote method 'caption:chat': Error: ";
  if (message.startsWith(prefix)) return message.slice(prefix.length);
  return message;
}

export async function askChat(ask: { facts: string; turns: ChatTurn[] }): Promise<ChatAnswer> {
  if (!chatAvailable()) {
    throw new Error("The AI chat only works in the desktop app.");
  }
  const bridge = getBridge()!;
  try {
    return await bridge.chat!(ask);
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
