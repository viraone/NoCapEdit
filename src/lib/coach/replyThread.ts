/**
 * Extract user replies (and their AI answers) for a single coach suggestion
 * from a chat thread.
 */

export interface ThreadTurn {
  id: number;
  role: string;
  text: string;
}

export interface ReplyItem {
  id: number;
  you: string;
  ai: string | null;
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

    items.push({ id: turn.id, you, ai });
  }

  return items;
}
