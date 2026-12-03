export interface ChatTurn {
  role: "you" | "ai";
  text: string;
}

export type ChatAnswer = { reply: string; by: "Mac Studio" | "DeepSeek" };

interface DesktopChatBridge {
  chat?(ask: { facts: string; turns: ChatTurn[] }): Promise<ChatAnswer>;
}

function getBridge(): DesktopChatBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return window.nocapDesktop?.caption as unknown as DesktopChatBridge | undefined;
}

export function chatAvailable(): boolean {
  const bridge = getBridge();
  return typeof bridge?.chat === "function";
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
