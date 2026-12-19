/**
 * @typedef {{ start: number, end: number, text: string, allowed: boolean }} Clause
 * @typedef {{ start: number, end: number }} Piece
 * @typedef {{ Why?: Clause, Proof?: Clause, Ending?: Clause }} StoryReply
 * @typedef {{ start: number, end: number, words: string, lacks: string }} ClosestEntry
 * @typedef {{ Why?: ClosestEntry, Proof?: ClosestEntry, Ending?: ClosestEntry }} ClosestResult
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
  const system = `You pick lines for a short TikTok about a litter box air purifier; reply with JSON only, e.g. {"Proof": 3, "closest": {"Why": {"line": 12, "lacks": "says where it is used, not how it works"}}}; the keys are the missing section names asked for, each value is the NUMBER of one listed line, or null when no line fits; use each number at most once; never invent numbers. If no line truly fits a part, leave that part out, and give the nearest line under "closest" with a few plain words saying what it lacks. Prefer a short line the customer says themselves; never a question, never an interviewer's introduction. For Why, a line about how or where it is used is near enough. ${defLines.join(". ")}.`;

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
 * @returns {StoryReply}
 */
function extractJson(content) {
  if (!content || typeof content !== "string") return null;
  const first = content.indexOf("{");
  const last = content.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) return null;
  return content.slice(first, last + 1);
}

export function parseStoryReply(content, candidates, missing) {
  /** @type {StoryReply} */
  const result = {};
  const json = extractJson(content);
  if (!json) return result;
  try {
    const obj = JSON.parse(json);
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

export function parseClosest(content, candidates, missing) {
  /** @type {ClosestResult} */
  const result = {};
  const json = extractJson(content);
  if (!json) return result;
  try {
    const obj = JSON.parse(json);
    const closest = obj.closest;
    if (!closest || typeof closest !== "object") return result;
    const order = ["Why", "Proof", "Ending"];
    for (const name of order) {
      if (!missing.includes(name)) continue;
      const entry = closest[name];
      if (entry === undefined || entry === null) continue;
      let line = null;
      let lacks = "";
      if (typeof entry === "number") {
        line = entry;
      } else if (typeof entry === "object") {
        line = entry.line;
        if (typeof entry.lacks === "string") {
          lacks = entry.lacks.trim().slice(0, 80);
        }
      }
      if (typeof line !== "number" || !Number.isInteger(line)) continue;
      if (line < 1 || line > candidates.length) continue;
      const c = candidates[line - 1];
      result[name] = {
        start: c.start,
        end: c.end,
        words: c.text,
        lacks,
      };
    }
  } catch {
    return {};
  }
  return result;
}
