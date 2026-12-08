import type { ChatMessage } from "@/lib/chat/chatStore";
import type { ChatTurn } from "@/lib/chat/chatBridge";

const MAX_MESSAGES = 12;
const MAX_TEXT = 8000;

function stripModelNotes(text: string): string {
  const lines = text.split("\n");
  const kept = lines.filter(
    (line) =>
      !line.startsWith("(Suggested changes:") &&
      !line.startsWith("(Prepared the Schedule form:")
  );
  return kept.join("\n").replace(/\s+$/, "");
}

function buildAiText(m: ChatMessage): string {
  let text = stripModelNotes(m.text);
  let block = "";
  if (m.raw && m.raw.length > 0) {
    block += "\n```changes\n" + JSON.stringify(m.raw) + "\n```";
  }
  if (m.schedule) {
    block += "\n```schedule\n" + JSON.stringify(m.schedule.raw) + "\n```";
  }
  if (block) {
    const budget = MAX_TEXT - block.length;
    if (text.length > budget) {
      text = text.slice(0, Math.max(0, budget));
    }
    text += block;
  }
  return text;
}

export function historyTurns(thread: ChatMessage[]): ChatTurn[] {
  return thread.slice(-MAX_MESSAGES).map((m) => {
    const text = m.role === "ai" ? buildAiText(m) : m.text;
    return { role: m.role, text: text.slice(0, MAX_TEXT) };
  });
}
