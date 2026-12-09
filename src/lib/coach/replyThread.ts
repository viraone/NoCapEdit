/**
 * Extract user replies (and their AI answers) for a single coach suggestion
 * from a chat thread.
 */

export interface ThreadTurn {
  id: number;
  role: string;
  text: string;
  proposal?: { changes: { type: string; seconds?: number }[] };
}

export interface ReplyItem {
  id: number;
  you: string;
  ai: string | null;
  startAt: number | null;
}

export function replyThread(thread: ThreadTurn[], fix: string): ReplyItem[] {
  const items: ReplyItem[] = [];
  const prefix = `About this suggestion: "${fix}"\n`;

  for (let i = 0; i < thread.length; i++) {
    const turn = thread[i];
    if (turn.role !== "you") continue;
    if (!turn.text.startsWith(prefix)) continue;

    const you = turn.text.slice(prefix.length).trim();

    const next = thread[i + 1];
    const ai = next && next.role !== "you" ? next.text : null;

    let startAt: number | null = null;
    if (next && next.role !== "you" && next.proposal?.changes) {
      for (const change of next.proposal.changes) {
        if (
          change.type === "cut_start" &&
          typeof change.seconds === "number" &&
          Number.isFinite(change.seconds) &&
          change.seconds >= 0
        ) {
          startAt = change.seconds;
        }
      }
    }

    items.push({ id: turn.id, you, ai, startAt });
  }

  return items;
}
