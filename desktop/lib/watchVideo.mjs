// Pure helpers for the AI video watcher that looks at stills and a transcript of a whole video.
// No imports; the desktop shell wires these into the Studio chat call.

/**
 * @typedef {{ time: number, jpeg: string }} WatchFrame
 * @typedef {{ duration: number, transcript: string, frames: WatchFrame[] }} WatchAsk
 * @typedef {{ about: string, kind: "cat" | "review" }} WatchReply
 */

const JPEG_PREFIX = "data:image/jpeg;base64,";
const BASE64_RE = /^[A-Za-z0-9+/=]+$/;

const SYSTEM_CONTENT =
  "You are watching a video before coaching it for TikTok, for a small store that sells litter box air purifiers to cat owners. " +
  "The pictures are spread across the whole video in time order and the transcript is what is said (it can contain mistakes). " +
  "Say what the video is about: who is in it, what happens, what is said; 1 to 2 plain short sentences, only what you see or hear, never guess. " +
  "Then say the kind: \"cat\" for a funny or cute cat clip, \"review\" for a how-to, demo, review or someone talking to camera. " +
  "Reply with JSON only: {\"about\": \"...\", \"kind\": \"cat\" or \"review\"}.";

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
  for (const frame of ask.frames) {
    content.push({ type: "text", text: "Picture at " + frame.time.toFixed(1) + " s:" });
    content.push({ type: "image_url", image_url: { url: frame.jpeg } });
  }
  return [system, { role: "user", content }];
}

/**
 * Cleans the model's reply text into a WatchReply, or null when it holds no usable JSON object.
 * Takes the text from the first "{" to the last "}", parses it, and drops bad entries. Returns null
 * when about is empty or kind is not "cat" or "review" (case-insensitive).
 * @param {unknown} content
 * @returns {WatchReply | null}
 */
export function parseWatchReply(content) {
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

  return { about, kind: kindRaw };
}
