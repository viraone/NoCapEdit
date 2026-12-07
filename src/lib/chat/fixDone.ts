import type { ChatMessage } from "@/lib/chat/chatStore";

export function fixPrompt(fix: string): string {
  return `Fix this in my video's opening: ${fix}`;
}

export function fixIsDone(messages: ChatMessage[], fix: string, currentPrint: string): boolean {
  const prompt = fixPrompt(fix);
  let latestUserIndex = -1;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role === "you" && m.text === prompt) {
      latestUserIndex = i;
    }
  }
  if (latestUserIndex === -1) return false;

  for (let i = latestUserIndex + 1; i < messages.length; i++) {
    const m = messages[i];
    if (m.role === "you") break;
    if (m.proposal) {
      const p = m.proposal;
      return p.after !== undefined && p.changes.length > 0 && p.after === currentPrint;
    }
  }
  return false;
}
