export type ViewerAsk = { ask: string; words: string[] };

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function viewerCoverage(
  asks: ViewerAsk[],
  spoken: string
): { said: string[]; notSaid: string[] } {
  const said: string[] = [];
  const notSaid: string[] = [];
  const lowerSpoken = spoken.toLowerCase();

  for (const ask of asks) {
    let found = false;
    if (ask.words.length > 0) {
      for (const word of ask.words) {
        const escaped = escapeRegExp(word.toLowerCase());
        const regex = new RegExp(`(^|\\s)${escaped}`, "i");
        if (regex.test(lowerSpoken)) {
          found = true;
          break;
        }
      }
    }
    if (found) {
      said.push(ask.ask);
    } else {
      notSaid.push(ask.ask);
    }
  }

  return { said, notSaid };
}
