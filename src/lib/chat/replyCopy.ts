import type { ChatMessage } from "@/lib/chat/chatStore";

function stripBold(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, "$1");
}

export function replyCopyText(message: ChatMessage): string {
  const parts: string[] = [];

  const text = stripBold(message.text ?? "").trim();
  if (text) {
    parts.push(text);
  }

  const proposal = message.proposal;
  if (proposal) {
    const steps = proposal.steps ?? [];
    const changes = proposal.changes ?? [];

    if (steps.length > 0) {
      const lines = ["Edit plan:"];
      steps.forEach((s, i) => {
        lines.push(`${i + 1}. ${s.summary}`);
      });
      parts.push(lines.join("\n"));
    } else if (changes.length > 0) {
      const lines = ["Suggested changes:"];
      changes.forEach((c) => {
        lines.push(`- ${c.summary}`);
      });
      parts.push(lines.join("\n"));
    }

    const refused = proposal.refused ?? [];
    if (refused.length > 0) {
      const lines = ["Could not do:"];
      refused.forEach((r) => {
        lines.push(`- ${r}`);
      });
      parts.push(lines.join("\n"));
    }
  }

  const missed = message.missed;
  if (missed && missed.state === "done" && missed.items.length > 0) {
    const lines = ["Not in this plan:"];
    missed.items.forEach((item) => {
      lines.push(`- ${item.asked} — ${item.why}`);
    });
    parts.push(lines.join("\n"));
  }

  return parts.join("\n\n");
}
