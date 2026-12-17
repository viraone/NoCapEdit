// Pure helpers for asking a chat model to suggest additions to a short TikTok reel about a
// cat litter box odor purifier. No imports; the desktop shell wires these into the Studio chat call.

export const SHOT_KINDS = ["product in use", "product", "cat", "person talking", "price label", "other"];

export const FALLBACK_WORDS = "Does your house smell like the litter box?";

function firstSentence(text) {
  const re = /[.!?](?=\s[A-Z]|$)/;
  const m = re.exec(text);
  let out = m ? text.slice(0, m.index + 1) : text;
  if (out.length > 160) {
    const cut = out.lastIndexOf(" ", 160);
    out = (cut > 0 ? out.slice(0, cut) : out.slice(0, 160)) + "…";
  }
  return out;
}

/**
 * Builds the two chat messages (system + user) that ask the model to classify one still frame.
 * @param {string} jpegBase64 the still as base64 (with or without the data: prefix)
 * @returns {{ role: string, content: unknown }[]}
 */
export function shotMessages(jpegBase64) {
  const raw = typeof jpegBase64 === "string" ? jpegBase64 : "";
  const prefix = "data:image/jpeg;base64,";
  const url = raw.startsWith(prefix) ? raw : prefix + raw;
  const system =
    "You see one still from a video about a cat litter box odor purifier. Answer ONLY JSON " +
    '{"kind": one of the kinds, "what": at most 10 words saying what is visible}. ' +
    '"product in use" means the purifier is mounted on or next to a litter box. ' +
    "Kinds: " + SHOT_KINDS.join(", ") + ".";
  return [
    { role: "system", content: system },
    {
      role: "user",
      content: [
        { type: "text", text: "Classify this still." },
        { type: "image_url", image_url: { url } },
      ],
    },
  ];
}

/**
 * Extracts { kind, what } from the model's reply, or null when unusable. Finds the first {...}
 * (it may be inside a code fence); kind must be in SHOT_KINDS; what is a string cut to 80 chars.
 * @param {unknown} replyText
 * @returns {{ kind: string, what: string } | null}
 */
export function parseShot(replyText) {
  if (typeof replyText !== "string") return null;
  const start = replyText.indexOf("{");
  if (start === -1) return null;
  const end = replyText.indexOf("}", start);
  if (end === -1) return null;
  let parsed;
  try {
    parsed = JSON.parse(replyText.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  if (!SHOT_KINDS.includes(parsed.kind)) return null;
  if (typeof parsed.what !== "string") return null;
  let what = parsed.what;
  if (what.length > 80) what = what.slice(0, 80);
  return { kind: parsed.kind, what };
}

/**
 * Builds the two chat messages (system + user, text only) that ask for reel suggestions.
 * @param {{ reel: { n: number, seconds: number, text: string, kind?: string, what?: string }[], shots: { id: number, seconds: number, text: string, kind: string, what: string }[] }} input
 * @returns {{ role: string, content: string }[]}
 */
export function suggestMessages({ reel, shots }) {
  const system =
    "You are a TikTok coach for a video about a cat litter box odor purifier called Purrified Air. " +
    "Keep every piece already in the reel; only suggest ADDING up to 3 things from the unused shots. " +
    "Never suggest filming anything new. Never suggest a shot that says a price. Do not invent spoken " +
    "words. Work through this checklist in order, and suggest each item the reel is missing: " +
    "(A) The purifier IN USE on a litter box while the result is spoken. If no reel piece has kind " +
    "\"product in use\" showing it mounted on a litter box, your FIRST suggestion must be the unused " +
    "\"product in use\" shot whose words talk about using it or the result (working, surprised, smell, " +
    "odor, results), together with the neighbouring shots that start and finish that thought (use 2 or 3 ids: if the shot just before it also shows the purifier and says how it was set up, you MUST include it); place it right " +
    "after the reel piece that explains the filter or the litter box. " +
    "(B) A short quiet ending, such as the sleeping cat with no words, placed after the last reel " +
    "piece, where the website purrifiedair.com can be put. " +
    "(C) Anything else only when it clearly adds something new. " +
    "\"words\" must be exactly one of these two lines, or null if the reel already opens with words " +
    "about the smell problem: \"Litter box smell: does this work?\" or \"Does your house smell like " +
    "the litter box?\". " +
    "Write for a person who is not technical. intro: ONE plain sentence, at most 20 words, about what the reel is missing; never say where anything goes and never say start, open or begin. title: at most 8 words, says what the viewer will SEE in the new clip (like Purifier on the litter box, or Sleeping cat), never the words spoken. why: ONE plain sentence, at most 20 words, why this clip helps the viewer; no words like shot, proves, id or number; never mention numbers of shots or pieces or these rules. " +
    "Answer ONLY JSON: {\"intro\": one short sentence, " +
    '"add": [{"ids": [shot ids], "after": reel piece number it goes after, or 0 for the start, ' +
    '"title": at most 8 words, "why": one or two plain sentences}], "words": {"text": words for ' +
    "the screen in the first 3 seconds, at most 8 words, \"why\": one sentence} or null}.";
  const reelLines = (reel || []).map((r) => `${r.n}. [${r.seconds}s] ${r.kind ? `(${r.kind}) ${r.what} | ` : ""}${r.text}`).join("\n");
  const shotLines = (shots || []).map((s) => `${s.id}. [${s.seconds}s] (${s.kind}) ${s.what} | ${s.text}`).join("\n");
  const user = `Reel pieces already in order:\n${reelLines}\n\nUnused shots:\n${shotLines}`;
  return [
    { role: "system", content: system },
    { role: "user", content: user },
  ];
}

/**
 * Cleans the model's suggestion reply, or null when there is no JSON or add is not an array.
 * @param {unknown} replyText
 * @param {number} shotCount
 * @param {number} reelCount
 * @returns {{ intro: string, add: { ids: number[], after: number, title: string, why: string }[], words: { text: string, why: string } | null } | null}
 */
export function parseSuggestions(replyText, shotCount, reelCount) {
  if (typeof replyText !== "string") return null;
  const start = replyText.indexOf("{");
  if (start === -1) return null;
  const end = replyText.lastIndexOf("}");
  if (end === -1 || end < start) return null;
  let parsed;
  try {
    parsed = JSON.parse(replyText.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.add)) return null;
  const intro = firstSentence(typeof parsed.intro === "string" ? parsed.intro.trim() : "");
  const used = new Set();
  const add = [];
  for (const entry of parsed.add) {
    if (add.length >= 3) break;
    if (!entry || typeof entry !== "object" || !Array.isArray(entry.ids)) continue;
    const ids = entry.ids;
    if (ids.length < 1 || ids.length > 3) continue;
    let ok = true;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (!Number.isInteger(id) || id < 1 || id > shotCount) { ok = false; break; }
      if (i > 0 && ids[i] !== ids[i - 1] + 1) { ok = false; break; }
      if (used.has(id)) { ok = false; break; }
    }
    if (!ok) continue;
    for (const id of ids) used.add(id);
    let after = Number.isInteger(entry.after) ? entry.after : reelCount;
    if (after < 0) after = 0;
    if (after > reelCount) after = reelCount;
    let title = typeof entry.title === "string" ? entry.title.trim() : "";
    if (title.length > 60) {
      const cut = title.lastIndexOf(" ", 60);
      title = cut > 0 ? title.slice(0, cut) : title.slice(0, 60);
    }
    let why = firstSentence(typeof entry.why === "string" ? entry.why.trim() : "");
    if (why.length > 240) why = why.slice(0, 240);
    add.push({ ids: ids.slice(), after, title, why });
  }
  const ALLOWED_WORDS = [
    "Litter box smell: does this work?",
    FALLBACK_WORDS,
  ];
  let words = null;
  if (parsed.words && typeof parsed.words === "object" && typeof parsed.words.text === "string" && parsed.words.text.length > 0) {
    let text = parsed.words.text;
    if (text.length > 60) text = text.slice(0, 60);
    const why = typeof parsed.words.why === "string" ? parsed.words.why : "";
    words = { text, why };
  }
  const trimmed = words ? words.text.trim() : "";
  const match = ALLOWED_WORDS.find((a) => a.toLowerCase() === trimmed.toLowerCase());
  const canonicalText = match || FALLBACK_WORDS;
  const wordsWhy = match && words && words.why ? words.why : "A question about the problem hooks the viewer before you introduce the solution.";
  return { intro, add, words: { text: canonicalText, why: wordsWhy } };
}
