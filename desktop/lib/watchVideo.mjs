// Pure helpers for the AI video watcher that looks at stills and a transcript of a whole video.
// No imports; the desktop shell wires these into the Studio chat call.

/**
 * @typedef {{ time: number, jpeg: string }} WatchFrame
 * @typedef {{ duration: number, transcript: string, frames: WatchFrame[] }} WatchAsk
 * @typedef {{ time: number, shows: string, tags: string[] }} WatchScene
 * @typedef {{ about: string, kind: "cat" | "review", scenes: WatchScene[], ending?: "verdict" | "result" | "downside" | "other" }} WatchReply
 */

const JPEG_PREFIX = "data:image/jpeg;base64,";
const BASE64_RE = /^[A-Za-z0-9+/=]+$/;

export const SCENE_TAGS = ["product_in_use", "product_still", "filter", "cat", "face", "problem", "words"];

const SYSTEM_CONTENT =
  "You are watching a video before coaching it for TikTok, for a small store that sells litter box air purifiers to cat owners. " +
  "The pictures are spread across the whole video in time order and the transcript is what is said (it can contain mistakes). " +
  "Say what the video is about: who is in it, what happens, what is said; 1 to 2 plain short sentences, only what you see or hear, never guess. " +
  "Then say the kind: \"cat\" for a funny or cute cat clip, \"review\" for a how-to, demo, review or someone talking to camera. " +
  "Also list every picture in order as scenes: n is the picture's number, shows is at most 12 plain words on what is on screen in that picture, and tags are any of these that fit, or an empty list: \"product_in_use\" (ONLY when a hand is touching the product, or it is being opened, taken apart, put together, sprayed, poured, switched on, or a meter or phone is measuring it), \"product_still\" (the product sits on or beside a litter box, table or floor with nobody touching it, even if it is probably running), \"filter\" (a filter is visible), \"cat\" (a cat is visible), \"face\" (a person talks to the camera), \"problem\" (dirty litter, a mess, or someone reacting to a bad smell), \"words\" (text is laid over the picture). Never use product_in_use and product_still together. Also say how the video ends, going by its last words and last picture: \"downside\" when the last one or two sentences are about a possible problem with the product (noise, cost, size, a pet being bothered), even when the speaker concludes it is fine; \"verdict\" only when the speaker ends by saying whether they recommend the product as a whole; \"result\" when it ends on what changed or what the product did; otherwise \"other\". Reply with JSON only: {\"about\": \"...\", \"kind\": \"cat\" or \"review\", \"ending\": \"verdict\" or \"result\" or \"downside\" or \"other\", \"scenes\": [{\"n\": 1, \"shows\": \"...\", \"tags\": [\"...\"]}]}.";

/**
 * True when `ask` is a usable watch request: an object with `duration` (finite number > 0),
 * `transcript` (string, 0..14000 chars), and `frames` (array of 1..16 items), each frame
 * `{ time: finite number >= 0, jpeg: string starting with "data:image/jpeg;base64," and at most
 * 400000 chars, with a non-empty base64-only part after the comma }`.
 * @param {unknown} ask
 * @returns {boolean}
 */
export function validWatchAsk(ask) {
  if (!ask || typeof ask !== "object") return false;
  const a = /** @type {{ duration?: unknown, transcript?: unknown, frames?: unknown }} */ (ask);
  if (typeof a.duration !== "number" || !Number.isFinite(a.duration) || a.duration <= 0) return false;
  if (typeof a.transcript !== "string") return false;
  if (a.transcript.length > 14000) return false;
  if (!Array.isArray(a.frames)) return false;
  if (a.frames.length < 1 || a.frames.length > 16) return false;
  for (const frame of a.frames) {
    if (!frame || typeof frame !== "object") return false;
    const f = /** @type {{ time?: unknown, jpeg?: unknown }} */ (frame);
    if (typeof f.time !== "number" || !Number.isFinite(f.time) || f.time < 0) return false;
    if (typeof f.jpeg !== "string") return false;
    if (!f.jpeg.startsWith(JPEG_PREFIX)) return false;
    if (f.jpeg.length > 400000) return false;
    const data = f.jpeg.slice(JPEG_PREFIX.length);
    if (!data || !BASE64_RE.test(data)) return false;
  }
  return true;
}

/**
 * Builds the chat messages: a system message, then one user message whose content is a text block
 * with the video length and transcript, followed by a label and an image block for each frame.
 * @param {WatchAsk} ask
 * @returns {{ role: string, content: string | unknown[] }[]}
 */
export function watchMessages(ask) {
  const system = { role: "system", content: SYSTEM_CONTENT };
  const transcriptText = ask.transcript ? ask.transcript : "No speech was heard.";
  const content = [
    { type: "text", text: "Video length: " + ask.duration.toFixed(1) + " seconds.\nTranscript:\n" + transcriptText },
  ];
  ask.frames.forEach((frame, i) => {
    const total = Math.floor(frame.time);
    const m = Math.floor(total / 60);
    const s = total % 60;
    const label = "Picture " + (i + 1) + " (at " + m + ":" + String(s).padStart(2, "0") + ")";
    content.push({ type: "text", text: label });
    content.push({ type: "image_url", image_url: { url: frame.jpeg } });
  });
  return [system, { role: "user", content }];
}

/**
 * Cleans the model's reply text into a WatchReply, or null when it holds no usable JSON object.
 * Takes the text from the first "{" to the last "}", parses it, and drops bad entries. Returns null
 * when about is empty or kind is not "cat" or "review" (case-insensitive).
 * @param {unknown} content
 * @param {number[]} [times]
 * @returns {WatchReply | null}
 */
export function parseWatchReply(content, times) {
  if (typeof content !== "string") return null;
  const first = content.indexOf("{");
  const last = content.lastIndexOf("}");
  if (first === -1 || last === -1 || last < first) return null;
  const slice = content.slice(first, last + 1);
  let obj;
  try {
    obj = JSON.parse(slice);
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const o = /** @type {Record<string, unknown>} */ (obj);

  let about = typeof o.about === "string" ? o.about.trim().replace(/\s+/g, " ") : "";
  about = about.slice(0, 300);
  if (!about) return null;

  const kindRaw = typeof o.kind === "string" ? o.kind.toLowerCase() : "";
  if (kindRaw !== "cat" && kindRaw !== "review") return null;

  const scenes = parseScenes(o.scenes, times);

  const ENDINGS = ["verdict", "result", "downside", "other"];
  const endingRaw = typeof o.ending === "string" ? o.ending.trim().toLowerCase() : "";
  if (ENDINGS.includes(endingRaw)) {
    return { about, kind: kindRaw, scenes, ending: endingRaw };
  }
  return { about, kind: kindRaw, scenes };
}

/**
 * @param {unknown} raw
 * @param {number[] | undefined} times
 * @returns {WatchScene[]}
 */
function parseScenes(raw, times) {
  if (!Array.isArray(times) || !Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const e = /** @type {Record<string, unknown>} */ (entry);
    const n = e.n;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > times.length) continue;
    if (seen.has(n)) continue;
    if (typeof e.shows !== "string") continue;
    const shows = e.shows.trim().replace(/\s+/g, " ").slice(0, 90);
    if (!shows) continue;
    seen.add(n);
    const tags = parseTags(e.tags);
    out.push({ time: times[n - 1], shows, tags });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

/**
 * @param {unknown} raw
 * @returns {string[]}
 */
function parseTags(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const t of raw) {
    if (typeof t !== "string") continue;
    const v = t.toLowerCase().trim();
    if (!SCENE_TAGS.includes(v)) continue;
    if (seen.has(v)) continue;
    seen.add(v);
    out.push(v);
  }
  if (seen.has("product_in_use") && seen.has("product_still")) {
    return out.filter((t) => t !== "product_still");
  }
  return out;
}
