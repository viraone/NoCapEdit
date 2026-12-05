// @ts-check
// The Post window's feed post: a still picture walked as far as Instagram's Share, left there for the
// page's countdown. Facebook and Threads are switched off for the post (postWalk.mjs).
import { typeable } from "./phone.mjs";
import { CAPTION_MAX } from "./postRules.mjs";
import { splitTags, tagPeople, tagSummary } from "./postTags.mjs";
import { findRow, need, safeTap, walkPost } from "./postWalk.mjs";
import { shownSong, songWanted } from "./windowMusic.mjs";

/** @typedef {Parameters<typeof walkPost>[0] & { share(n: { x: number, y: number }): Promise<{ shared: boolean, why?: string }> }} SharePhone */
const BY_HAND = "Instagram is where it was left, in the phone panel. Facebook and Threads may still be on: check before sharing there by hand.";

/** What the window asked for, checked before Instagram is touched. @param {Record<string, unknown>} raw */
export function windowPostWanted(raw) {
  const text = (/** @type {unknown} */ v) => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").trim() : "");
  const caption = text(raw.caption);
  const location = text(raw.location).replace(/\s+/g, " ").slice(0, 80);
  const people = (Array.isArray(raw.people) ? raw.people : []).map((p) => text(p).replace(/^@/, "")).filter(Boolean);
  const dropped = [...new Set([...typeable(caption).dropped, ...typeable(location).dropped])];
  const no = (/** @type {string} */ why) => /** @type {const} */ ({ ok: false, why });
  if (caption.length > CAPTION_MAX) return no(`The caption is longer than ${CAPTION_MAX} characters.`);
  if (dropped.length) return no(`The phone cannot type ${dropped.join(" ")}. Take it out.`);
  const song = songWanted(raw.song, raw.artist);
  if (!song.ok) return no(song.why);
  const value = { caption, location, people, ...(song.value ? { music: song.value } : {}) };
  return { ok: /** @type {const} */ (true), value };
}

/** @typedef {{ caption: string, location: string, people: string[], music?: { title: string, artist: string } | null, shownSong?: string }} Wanted */

/** The Ratio choice that keeps a picture's own shape ("" for a square one). @param {number} width @param {number} height */
export function shapeChoice(width, height) {
  const r = width / height;
  return r > 1.01 ? "Landscape" : r < 0.99 ? "Portrait" : "";
}

/** Instagram opens a handed-over picture cropped square: this picks its own shape. @param {SharePhone} phone @param {string} choice */
async function keepShape(phone, choice) {
  phone.step("Keeping the picture's shape");
  const ratio = await need(phone, { desc: "Ratio" }, 40000, "the Ratio button");
  await safeTap(phone, ratio.hit);
  const option = await need(phone, { desc: choice }, 15000, `the ${choice} choice`);
  await safeTap(phone, option.hit);
  await phone.wait(1000);
  const done = await need(phone, { id: "bottom_sheet_done_button" }, 15000, "the Done button");
  await safeTap(phone, done.hit);
  await phone.wait(1500);
}

/** The phone, with the picture's shape chosen as part of opening Instagram. A choice that cannot be made stops the walk, so nothing is shared. @template {SharePhone} T @param {T} phone @param {string} choice from shapeChoice @returns {T} */
export function keepingShape(phone, choice) {
  return {
    ...phone,
    open: async () => {
      await phone.open();
      if (choice) await keepShape(phone, choice);
    },
  };
}

/** @param {SharePhone} phone @param {Wanted} wanted @param {string} [choice] from shapeChoice */
export async function preparePost(phone, wanted, choice = "") {
  /** @type {Awaited<ReturnType<typeof tagPeople>>} */
  let tags = { tagged: [], missed: [], extra: [] };
  const afterLocation = wanted.people.length ? async () => { tags = await tagPeople(phone, wanted.people); } : undefined;
  const walked = await walkPost(keepingShape(phone, choice), { caption: wanted.caption, location: wanted.location, music: wanted.music ?? null, afterLocation });
  const notes = [...walked.notes];
  /** @type {string[]} */
  const problems = [];
  if (phone.cancelled()) return { ready: false, stoppedAt: "cancelled", notes, problems };
  if (!walked.ready) return { ready: false, stoppedAt: "failed", error: `${walked.why} ${BY_HAND}`, notes, problems };
  notes.push("Facebook and Threads: off for this post.");
  // Anything asked for that did not happen is a problem: the window then does not count down to Share.
  const at = (/** @type {string[]} */ names) => names.map((n) => `@${n.replace(/^@/, "")}`).join(" ");
  const asked = splitTags(wanted.people);
  const done = new Set(tags.tagged.map((n) => n.toLowerCase()));
  const missed = [...asked.invalid, ...asked.valid.filter((n) => !done.has(n.toLowerCase()))];
  if (tags.tagged.length) notes.push(`Tagged: ${at(tags.tagged)}`);
  if (missed.length) problems.push(`Not tagged: ${at(missed)}.`);
  if (tags.extra.length) problems.push(`Tagged without being asked: ${at(tags.extra)}. Check Tag people before sharing.`);
  if (wanted.music) {
    wanted.shownSong = await shownSong(phone);
    if (wanted.shownSong === "") problems.push("The song could not be read back. Check it in the phone panel before sharing.");
  }
  return { ready: true, notes, problems };
}

/** Whether the Tag people row still shows the people that were prepared. @param {SharePhone} phone @param {string[]} people @param {Awaited<ReturnType<SharePhone["look"]>>} top */
async function sameTags(phone, people, top) {
  const asked = splitTags(people).valid;
  const row = asked.length ? await findRow(phone, (n) => n.id === "tag_people_string") : null;
  const shown = (row?.nodes ?? top).find((n) => n.id === "metadata_textview_people")?.text.trim() ?? "";
  return shown.toLowerCase() === tagSummary(asked).toLowerCase();
}

/** Taps Share, only if the "New post" screen still shows the caption and tags that were prepared. @param {SharePhone} phone @param {Wanted} wanted */
export async function sharePrepared(phone, wanted) {
  for (let i = 0; i < 4; i++) {
    await phone.scroll("up");
    await phone.wait(700);
  }
  const nodes = await phone.look();
  const title = nodes.find((n) => n.id === "action_bar_textview_title")?.text;
  const share = nodes.find((n) => n.id === "share_footer_button");
  const caption = nodes.find((n) => n.id === "caption_input_text_view")?.text.trim();
  const same = !wanted.caption || caption === typeable(wanted.caption).lines.join("\n").trim();
  if (title !== "New post" || !share || !same || !(await sameTags(phone, wanted.people, nodes))) return { shared: false, why: "The post screen changed, so Share was not tapped. Look at the phone panel." };
  if (wanted.music) {
    const shown = wanted.shownSong ?? "";
    if (!shown || (await shownSong(phone)) !== shown) return { shared: false, why: "The post screen changed, so Share was not tapped. Look at the phone panel." };
  }
  if (phone.cancelled()) return { shared: false, why: "Stopped before Share was tapped. Nothing was posted." };
  return phone.share(share);
}
