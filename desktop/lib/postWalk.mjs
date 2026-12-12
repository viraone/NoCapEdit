// Drives Instagram's "New post" screens on a real public account. Never taps Share.
// Strict: anything unexpected stops the run.

import { sameTrack, songQuery, typeable } from "./phone.mjs";
import { byThemAlone, pickTrack } from "./songPick.mjs";
import { pickVenue } from "./venuePick.mjs";

/**
 * @typedef {import("./phone.mjs").UiNode} UiNode
 */

/**
 * @typedef {object} PostPhone
 * @property {() => Promise<void>} open
 * @property {() => Promise<UiNode[]>} look
 * @property {(want: {id?: string, text?: string, desc?: string}, ms: number) => Promise<{hit: UiNode, nodes: UiNode[]} | null>} waitFor
 * @property {(node: {x: number, y: number}) => Promise<unknown>} tap
 * @property {(text: string) => Promise<unknown>} type
 * @property {(fieldId: string, text: string) => Promise<boolean>} typeChecked
 * @property {() => Promise<unknown>} back
 * @property {(direction: "down" | "up") => Promise<unknown>} scroll
 * @property {(ms: number) => Promise<unknown>} wait
 * @property {(label: string) => void} step
 * @property {() => boolean} cancelled
 */

/** A failure with its message. */
class Stop extends Error {}

const CANCELLED = "Stopped before Share was tapped. Nothing was posted.";
const FAIL_SUFFIX = " Nothing was shared.";

/**
 * @param {PostPhone} phone
 * @param {UiNode} node
 */
export async function safeTap(phone, node) {
  if (phone.cancelled()) throw new Stop(CANCELLED);
  if (node.id === "share_footer_button" || node.text === "Share" || node.desc === "Share") {
    throw new Stop("Refused to tap Share.");
  }
  const nodes = await phone.look();
  const share = nodes.find((n) => n.id === "share_footer_button");
  if (share && node.y >= share.y - 120) {
    const isAudioBar = node.id === "audio_bar_select_tap_target";
    const stillThere = isAudioBar && nodes.some((n) => n.id === "audio_bar_select_tap_target" && n.x === node.x && n.y === node.y);
    if (!stillThere) throw new Stop("That row is under the Share button.");
  }
  return phone.tap(node);
}

/**
 * @param {PostPhone} phone
 * @param {(n: UiNode) => boolean} match
 * @returns {Promise<{hit: UiNode, nodes: UiNode[]} | null>}
 */
export async function findRow(phone, match) {
  for (let i = 0; i < 6; i++) {
    const nodes = await phone.look();
    const hit = nodes.find(match);
    const share = nodes.find((n) => n.id === "share_footer_button");
    if (hit && (!share || hit.y < share.y - 120)) return { hit, nodes };
    await phone.scroll("down");
    await phone.wait(700);
  }
  return null;
}

/**
 * @param {PostPhone} phone
 * @param {{id?: string, text?: string, desc?: string}} want
 * @param {number} ms
 * @param {string} what
 * @returns {Promise<{hit: UiNode, nodes: UiNode[]}>}
 */
export async function need(phone, want, ms, what) {
  const r = await phone.waitFor(want, ms);
  if (!r) throw new Stop(`Instagram did not show ${what.replace(/\.$/, "")}.${FAIL_SUFFIX}`);
  return r;
}

/**
 * @param {PostPhone} phone
 */
async function stepOpen(phone) {
  phone.step("Opening Instagram");
  await phone.open();
  const tray = await need(phone, { id: "media_thumbnail_tray_button" }, 40000, "the media tray.");
  await safeTap(phone, tray.hit);
  const cap = await need(phone, { id: "caption_input_text_view" }, 20000, "the caption box.");
  const title = cap.nodes.find((n) => n.id === "action_bar_textview_title");
  if (!title || title.text !== "New post") throw new Stop(`The screen title was not "New post".${FAIL_SUFFIX}`);
}

/**
 * @param {PostPhone} phone
 * @param {string} caption
 */
async function stepCaption(phone, caption) {
  phone.step("Writing the caption");
  const t = typeable(caption);
  if (t.dropped.length > 0) throw new Stop(`The caption had characters the phone cannot type: ${t.dropped.join(" ")}.${FAIL_SUFFIX}`);
  const expected = t.lines.join("\n").trim();
  const ok = await phone.typeChecked("caption_input_text_view", expected);
  if (!ok) throw new Stop(`The caption did not match what was typed.${FAIL_SUFFIX}`);
  const nodes = await phone.look();
  const done = nodes.find((n) => n.id === "caption_done_button");
  if (done) await safeTap(phone, done);
  else await phone.back();
  await need(phone, { id: "share_footer_button" }, 20000, "the post screen.");
}

/**
 * @param {PostPhone} phone
 * @param {{title: string, artist: string}} music
 * @param {string[]} notes
 * @returns {Promise<{title: string, artist: string}>}
 */
async function stepMusic(phone, music, notes) {
  phone.step("Adding the song");
  const row = await findRow(phone, (n) => n.id === "music_row_title");
  if (!row) throw new Stop(`Instagram did not show the song row.${FAIL_SUFFIX}`);
  await safeTap(phone, row.hit);
  await need(phone, { id: "row_search_edit_text" }, 15000, "the song search box.");
  const query = typeable(songQuery(music.title, music.artist)).lines.join(" ").trim();
  const ok = await phone.typeChecked("row_search_edit_text", query);
  if (!ok) throw new Stop(`The song search did not match what was typed.${FAIL_SUFFIX}`);
  /** @type {ReturnType<typeof pickTrack> | null} */
  let found = null;
  for (let i = 0; i < 10; i++) {
    await phone.wait(1500);
    const nodes = await phone.look();
    if (nodes.some((n) => n.id === "music_search_results_container")) {
      found = pickTrack(nodes, music.title, music.artist);
      if (found.count > 0) break;
    }
  }
  if (!found || found.count !== 1 || !found.row) {
    const n = found ? found.count : 0;
    throw new Stop(`Instagram matched ${n} song(s) for "${music.title}" by "${music.artist}".${FAIL_SUFFIX}`);
  }
  await safeTap(phone, found.row);
  const bar = await need(phone, { id: "audio_bar_select_tap_target" }, 12000, "the audio bar.");
  const named = sameTrack(bar.hit.desc, music.title, music.artist);
  const barWrong = named && byThemAlone(found.row.desc, music.title, music.artist) && !byThemAlone(bar.hit.desc, music.title, music.artist);
  if (!named || barWrong) throw new Stop(`The audio bar was not the song asked for.${FAIL_SUFFIX}`);
  await safeTap(phone, bar.hit);
  const done = await need(phone, { desc: "Done" }, 20000, "the Done button.");
  const title = done.nodes.find((n) => n.id === "action_bar_title");
  if (!title || title.text !== "Add audio") throw new Stop(`The audio screen title was not "Add audio".${FAIL_SUFFIX}`);
  await safeTap(phone, done.hit);
  const shown = await need(phone, { id: "music_track_title" }, 20000, "the chosen song.");
  const sub = shown.nodes.find((n) => n.id === "music_track_subtitle");
  if (shown.hit.text !== named.title || !sub || sub.text !== named.artist) {
    throw new Stop(`The song shown was not "${named.title}" by "${named.artist}".${FAIL_SUFFIX}`);
  }
  notes.push(`Song: ${named.title} by ${named.artist}`);
  return named;
}

/**
 * @param {PostPhone} phone
 * @param {string} location
 * @param {string[]} notes
 */
async function stepLocation(phone, location, notes) {
  phone.step("Adding the location");
  const row = await findRow(phone, (n) => n.text === "Add location");
  if (!row) throw new Stop(`Instagram did not show the location row.${FAIL_SUFFIX}`);
  await safeTap(phone, row.hit);
  let field = await need(phone, { id: "row_search_edit_text" }, 15000, "the location search box.");
  await safeTap(phone, field.hit);
  await phone.wait(1500);
  field = await need(phone, { id: "row_search_edit_text" }, 15000, "the location search box.");
  await phone.type(location);
  await phone.wait(1000);
  field = await need(phone, { id: "row_search_edit_text" }, 15000, "the location search box.");
  const expected = typeable(location).lines.join(" ").trim();
  if (field.hit.text.trim() !== expected) {
    throw new Stop(`The location search did not match what was typed.${FAIL_SUFFIX}`);
  }
  await phone.wait(3500);
  const nodes = await phone.look();
  const rows = nodes.filter((n) => n.id === "row_venue_title");
  const result = pickVenue(rows.map((n) => n.text), location);
  if (!result.ok) {
    throw new Stop(result.why + FAIL_SUFFIX);
  }
  const chosen = rows[result.index].text.trim();
  await safeTap(phone, rows[result.index]);
  await need(phone, { id: "share_footer_button" }, 20000, "the post screen.");
  if (chosen.toLowerCase() === location.trim().toLowerCase()) {
    notes.push(`Location: ${chosen}`);
  } else {
    notes.push(`Location: ${chosen} (you typed "${location}")`);
  }
  return chosen;
}

/**
 * @param {PostPhone} phone
 */
async function stepCrossPosting(phone) {
  phone.step("Turning off Facebook and Threads");
  const found = await findRow(phone, (n) => n.text.startsWith("Also share on"));
  if (!found) throw new Stop(`Instagram did not show the cross-posting row.${FAIL_SUFFIX}`);
  const state = found.nodes.find((n) => n.id === "inline_subtitle" && Math.abs(n.y - found.hit.y) <= 60);
  if (state?.text === "Off") return "Off";
  await safeTap(phone, found.hit);
  await need(phone, { id: "share_switch" }, 15000, "the cross-posting switches.");
  for (let i = 0; i < 5; i++) {
    let nodes = await phone.look();
    const sw = nodes.find((n) => n.id === "share_switch" && n.checked === true);
    if (!sw) break;
    await safeTap(phone, sw);
    await phone.wait(1500);
    nodes = await phone.look();
    const headline = nodes.find((n) => n.id === "igds_alert_dialog_headline");
    if (headline) {
      if (!headline.text.startsWith("Stop sharing to")) {
        throw new Stop(`Unexpected dialog headline: "${headline.text}".${FAIL_SUFFIX}`);
      }
      const button = nodes.find((n) => n.id === "igds_alert_dialog_primary_button" && n.text === "Don't share this post");
      if (!button) {
        throw new Stop(`Unexpected dialog button.${FAIL_SUFFIX}`);
      }
      await safeTap(phone, button);
      await phone.wait(1500);
    }
  }
  const nodes = await phone.look();
  if (nodes.some((n) => n.checked === true)) {
    throw new Stop(`A cross-posting switch was still on.${FAIL_SUFFIX}`);
  }
  await phone.back();
  await need(phone, { id: "share_footer_button" }, 15000, "the post screen.");
  // With Threads greyed out Instagram writes "1 unavailable", not "Off". Every switch was just read
  // as off, so that one wording is accepted for this run.
  const row = await findRow(phone, (n) => n.text.startsWith("Also share on"));
  const after = row?.nodes.find((n) => n.id === "inline_subtitle" && Math.abs(n.y - row.hit.y) <= 60)?.text ?? "";
  return /^\d+ unavailable$/.test(after) ? after : "Off";
}

/**
 * @param {PostPhone} phone
 * @param {UiNode[][]} reads
 * @param {{caption: string, location: string, music: {title: string, artist: string} | null}} options
 * @param {{title: string, artist: string} | null} chosen
 */
function verifyFinalState(phone, reads, options, chosen, offText = "Off") {
  // caption check
  if (options.caption) {
    const expected = typeable(options.caption).lines.join("\n").trim();
    const found = reads.some((nodes) =>
      nodes.some((n) => n.id === "caption_input_text_view" && n.text.trim() === expected)
    );
    if (!found) throw new Stop(`The caption did not match what was typed.${FAIL_SUFFIX}`);
  }

  // song check
  if (options.music && chosen) {
    const hasTitle = reads.some((nodes) =>
      nodes.some((n) => n.id === "music_track_title" && n.text === chosen.title)
    );
    const hasSub = reads.some((nodes) =>
      nodes.some((n) => n.id === "music_track_subtitle" && n.text === chosen.artist)
    );
    if (!hasTitle || !hasSub) {
      throw new Stop(`The song shown was not "${chosen.title}" by "${chosen.artist}".${FAIL_SUFFIX}`);
    }
  } else {
    const anyTitle = reads.some((nodes) =>
      nodes.some((n) => n.id === "music_track_title")
    );
    if (anyTitle) throw new Stop(`A song was present but none was asked for.${FAIL_SUFFIX}`);
  }

  // location check
  if (options.location) {
    const hasRemove = reads.some((nodes) =>
      nodes.some((n) => n.desc === "Remove location")
    );
    if (!hasRemove) throw new Stop(`The location was not shown as added.${FAIL_SUFFIX}`);
    const locLower = options.location.trim().toLowerCase();
    const hasLocText = reads.some((nodes) =>
      nodes.some((n) => n.text.trim().toLowerCase() === locLower)
    );
    if (!hasLocText) throw new Stop(`The location text did not match what was asked for.${FAIL_SUFFIX}`);
  } else {
    const anyRemove = reads.some((nodes) =>
      nodes.some((n) => n.desc === "Remove location")
    );
    if (anyRemove) throw new Stop(`A location was present but none was asked for.${FAIL_SUFFIX}`);
  }

  // cross-posting check
  let foundOff = false;
  for (const nodes of reads) {
    for (const node of nodes) {
      if (node.text.startsWith("Also share on")) {
        const sub = nodes.find(
          (n) => n.id === "inline_subtitle" && Math.abs(n.y - node.y) <= 60
        );
        if (sub && sub.text !== "Off" && sub.text !== offText) {
          throw new Stop(`A cross-posting switch was still on.${FAIL_SUFFIX}`);
        }
        if (sub && (sub.text === "Off" || sub.text === offText)) {
          foundOff = true;
        }
      }
    }
  }
  if (!foundOff) throw new Stop(`No cross-posting row was confirmed off.${FAIL_SUFFIX}`);
}

/**
 * @param {PostPhone} phone
 * @param {{caption: string, location: string, music: {title: string, artist: string} | null, afterLocation?: () => Promise<unknown>}} options
 * @returns {Promise<{ready: boolean, why: string, notes: string[]}>}
 */
export async function walkPost(phone, options) {
  /** @type {string[]} */
  const notes = [];
  try {
    await stepOpen(phone);
    if (options.caption) await stepCaption(phone, options.caption);
    /** @type {{title: string, artist: string} | null} */
    let chosen = null;
    if (options.music) chosen = await stepMusic(phone, options.music, notes);
    let chosenLocation = "";
    if (options.location) chosenLocation = await stepLocation(phone, options.location, notes);
    if (options.afterLocation) await options.afterLocation();
    const offText = await stepCrossPosting(phone);

    phone.step("Checking everything");
    /** @type {UiNode[][]} */
    const reads = [];
    for (let i = 0; i < 4; i++) {
      await phone.scroll("up");
      await phone.wait(700);
    }
    for (let i = 0; i < 5; i++) {
      reads.push(await phone.look());
      await phone.scroll("down");
      await phone.wait(700);
    }
    const finalOptions = options.location ? { ...options, location: chosenLocation } : options;
    verifyFinalState(phone, reads, finalOptions, chosen, offText);

    return { ready: true, why: "", notes };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const why = msg === CANCELLED ? CANCELLED : msg.endsWith(FAIL_SUFFIX) ? msg : `${msg}${FAIL_SUFFIX}`;
    return { ready: false, why, notes };
  }
}

/**
 * @param {PostPhone} phone
 * @returns {Promise<boolean>}
 */
export async function discardPost(phone) {
  try {
    for (let i = 0; i < 9; i++) {
      const nodes = await phone.look();
      const headline = nodes.find(
        (n) => n.id === "igds_alert_dialog_headline" && n.text === "Start over?"
      );
      const button = nodes.find(
        (n) => n.id === "igds_alert_dialog_primary_button" && n.text === "Start over"
      );
      if (headline && button) {
        await phone.tap(button);
        return true;
      }
      if (i < 8) {
        await phone.back();
        await phone.wait(1500);
      }
    }
    return false;
  } catch {
    return false;
  }
}
