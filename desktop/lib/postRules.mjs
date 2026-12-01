// A scheduled flyer post (a still picture in the feed). It is a queue item with kind "post"; a Story
// has no kind, so saved Stories read as before. Posts are saved under their own key, "posts": a build
// that does not know about them ignores them, and so can never post a flyer as a Story.
import { typeable } from "./phone.mjs";
import { parseQueue, parseWanted } from "./schedule.mjs";

export const CAPTION_MAX = 2200;

/** @param {unknown} item */
export const isPost = (item) => /** @type {{ kind?: unknown }} */ (item)?.kind === "post";

const captionOf = (/** @type {unknown} */ v) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : "");
const oneLine = (/** @type {unknown} */ v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, 80) : "");

/**
 * Only what a post has: time, caption, location, song. Everything only a Story has is emptied.
 * @template {{ options: any }} T @param {T} value @param {any} options
 */
function shaped(value, options) {
  const caption = captionOf(options?.caption);
  const location = oneLine(options?.location);
  const empty = { mute: false, overlay: "", linkUrl: "", linkLabel: "", mentions: [] };
  return { ...value, kind: /** @type {const} */ ("post"), audience: /** @type {const} */ ("story"), highlight: "", options: { ...value.options, ...empty, caption, location } };
}

/** @param {any} raw @param {number} now */
export function parsePostWanted(raw, now) {
  const options = raw?.options ?? {};
  const parsed = parseWanted({ at: raw?.at, audience: "story", highlight: "", options: { music: options.music } }, now);
  if (!parsed.ok) return parsed;
  const value = shaped(parsed.value, options);
  const { caption, location } = value.options;
  const no = (/** @type {string} */ why) => /** @type {const} */ ({ ok: false, why });
  if (caption.length > CAPTION_MAX) return no(`The caption is longer than ${CAPTION_MAX} characters.`);
  const dropped = [...new Set([...typeable(caption).dropped, ...typeable(location).dropped])];
  if (dropped.length > 0) return no(`The phone cannot type ${dropped.join(" ")}. Take it out.`);
  return { ok: /** @type {const} */ (true), value };
}

/** The queue as it is written to disk. @param {import("./schedule.mjs").Queue} queue */
export function queueFileText(queue) {
  const items = queue.items.filter((i) => !isPost(i));
  const posts = queue.items.filter(isPost);
  return JSON.stringify(posts.length > 0 ? { ...queue, items, posts } : { ...queue, items }, null, 2);
}

/** @param {string} text */
export function parsePostQueue(text) {
  const queue = parseQueue(text);
  if (!queue) return null;
  const raw = JSON.parse(text);
  const saved = Array.isArray(raw.posts) ? raw.posts : [];
  const read = parseQueue(JSON.stringify({ ...raw, items: saved }));
  const posts = (read?.items ?? []).map((item) => shaped(item, saved.find((/** @type {any} */ s) => s?.id === item.id)?.options));
  return { ...queue, items: [...queue.items, ...posts] };
}
