/**
 * Extract user replies (and their AI answers) for a single coach suggestion
 * from a chat thread.
 */

export interface ThreadTurn {
  id: number;
  role: string;
  text: string;
  proposal?: { changes: { type: string; seconds?: number }[] };
  schedule?: unknown;
}

export interface ReplyItem {
  id: number;
  you: string;
  ai: string | null;
  startAt: number | null;
  answerId: number | null;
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
    const isAnswer = !!next && next.role !== "you";
    const ai = isAnswer ? next!.text : null;
    const answerId = isAnswer ? next!.id : null;

    let startAt: number | null = null;
    if (isAnswer && next!.proposal?.changes) {
      for (const change of next!.proposal.changes) {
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

    items.push({ id: turn.id, you, ai, startAt, answerId });
  }

  return items;
}

export function isReplyPrompt(text: string): boolean {
  const prefix = 'About this suggestion: "';
  if (!text.startsWith(prefix)) return false;
  return text.indexOf('"\n', prefix.length) !== -1;
}

export function withoutReplies<T extends ThreadTurn>(thread: T[]): T[] {
  const result: T[] = [];
  for (let i = 0; i < thread.length; i++) {
    const turn = thread[i];
    if (turn.role === "you" && isReplyPrompt(turn.text)) {
      const next = thread[i + 1];
      const isAnswer = !!next && next.role !== "you";
      if (isAnswer && next!.schedule) {
        result.push(turn);
        result.push(next!);
        i++;
        continue;
      }
      // Otherwise drop the prompt; if next is an answer, drop it too.
      if (isAnswer) {
        i++;
      }
      continue;
    }
    result.push(turn);
  }
  return result;
}

export function endsWithReply(thread: ThreadTurn[]): boolean {
  let lastYou: ThreadTurn | null = null;
  for (const turn of thread) {
    if (turn.role === "you") lastYou = turn;
  }
  if (!lastYou) return false;
  return isReplyPrompt(lastYou.text);
}
