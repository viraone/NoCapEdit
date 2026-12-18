/**
 * @typedef {{ start: number, end: number, text: string, allowed: boolean }} Clause
 * @typedef {{ start: number, end: number }} Piece
 */

/**
 * Builds the system and user messages for asking the model to pick one line for each missing section.
 * @param {Clause[]} marked
 * @param {Piece[]} pieces
 * @param {string[]} missing
 * @returns {{ messages: { role: string, content: string }[], candidates: Clause[] } | null}
 */
export function storyAskMessages(marked, pieces, missing) {
  if (!missing || missing.length === 0) return null;

  const candidates = marked.filter((c) => {
    if (!c.allowed) return false;
    const trimmed = c.text.trim();
    if (!/[.!]["']?$/.test(trimmed)) return false;
    if (c.end - c.start > 10) return false;
    for (const p of pieces) {
      if (c.start < p.end && c.end > p.start) return false;
    }
    return true;
  });

  if (candidates.length === 0) return null;

  const defs = {
    Why: "Why = a line that explains how it works or what is inside (filter, fan, how it is used)",
    Proof: "Proof = a line telling of something that ALREADY HAPPENED that shows it works, however it is worded: a result the speaker saw or smelled ('I was very surprised by the results', 'I can't smell it anymore'), something others noticed ('nobody could tell we have cats'), a change ('it used to stink and now it doesn't') or time in use ('we've had it two weeks and it still works'). A promise ('you should notice', 'it will'), an instruction or a description of the product is NOT proof; use null then",
    Ending: "Ending = a closing line: the verdict, the result, or what to expect; never a downside, a doubt, a price or a shop-now push",
  };

  const defLines = missing.map((name) => defs[name]).filter(Boolean);
  const system = `You pick lines for a short TikTok about a litter box air purifier; reply with JSON only, e.g. {"Proof": 3, "Ending": 7}; the keys are the missing section names asked for, each value is the NUMBER of one listed line, or null when no line fits; use each number at most once; never invent numbers. ${defLines.join(". ")}.`;

  const user = `Missing sections: ${missing.join(", ")}\n${candidates.map((c, i) => `${i + 1}. ${c.text}`).join("\n")}`;

  return {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    candidates,
  };
}

/**
 * Parses the model reply to find the chosen candidate objects for each missing section.
 * @param {string | undefined} content
 * @param {Clause[]} candidates
 * @param {string[]} missing
 * @returns {{ Why?: Clause, Proof?: Clause, Ending?: Clause }}
 */
export function parseStoryReply(content, candidates, missing) {
  const result = {};
  if (!content || typeof content !== "string") return result;
  const match = content.match(/\{[^{}]*\}/);
  if (!match) return result;
  try {
    const obj = JSON.parse(match[0]);
    const used = new Set();
    const order = ["Why", "Proof", "Ending"];
    for (const name of order) {
      if (!missing.includes(name)) continue;
      let n = obj[name];
      if (typeof n === "string") {
        n = Number(n);
      }
      if (typeof n !== "number" || !Number.isInteger(n)) continue;
      if (n < 1 || n > candidates.length) continue;
      if (used.has(n)) continue;
      used.add(n);
      result[name] = candidates[n - 1];
    }
  } catch {
    return {};
  }
  return result;
}
