// Decides whether Share is tapped for one scheduled flyer post. Strict: anything unexpected stops the run.
import { walkPost, discardPost } from "./postWalk.mjs";

const STOPPED = "Stopped before Share was tapped. Nothing was posted.";

/**
 * @typedef {import("./postWalk.mjs").PostPhone} PostPhone
 * @typedef {PostPhone & { share: (node: {x: number, y: number}) => Promise<{shared: boolean, why?: string}> }} SharePhone
 */

/**
 * @param {SharePhone} phone
 * @param {{options: {caption?: string, location?: string, music?: {title: string, artist: string} | null}, rehearse?: boolean}} job
 * @param {{step: (label: string) => void, beforeShare: () => boolean}} hooks
 * @returns {Promise<{shared: boolean, why?: string, details: string[], tapped?: boolean}>}
 */
export async function runPost(phone, job, hooks) {
  /** @type {string[]} */
  let details = [];
  /** @param {string} why */
  const fail = (why) => ({ shared: false, why, details, tapped: false });

  const options = job.options;
  const music = options.music ?? null;
  if (music && (!music.title.trim() || !music.artist.trim())) {
    return fail("Type both the song and the artist. Nothing was shared.");
  }

  const out = await walkPost(phone, {
    caption: options.caption ?? "",
    location: options.location ?? "",
    music: music ?? null,
  });
  details = [...out.notes];

  if (job.rehearse) {
    if (phone.cancelled()) {
      return fail("The rehearsal was stopped. The draft may still be open on the phone.");
    }
    hooks.step("Discarding the draft");
    if (!(await discardPost(phone))) {
      details.push("The draft may still be open on the phone: discard it there.");
    }
    return fail(out.why);
  }

  if (!out.ready) return fail(out.why);

  const found = await phone.waitFor({ id: "share_footer_button" }, 8000);
  if (!found) return fail("Instagram's Share button is not on screen. Nothing was shared.");

  if (phone.cancelled()) return fail(STOPPED);
  if (!hooks.beforeShare()) {
    return fail("Not shared: it was stopped or paused, or it was more than 30 minutes late.");
  }

  hooks.step("Sharing");
  try {
    const result = await phone.share(found.hit);
    const nodes = await phone.look();
    if (nodes.some((n) => n.id === "igds_alert_dialog_headline" || n.id === "bottom_sheet_drag_handle_prism")) {
      return {
        shared: false,
        why: "Share was tapped, then Instagram asked something. Check Instagram before posting it again.",
        details,
        tapped: true,
      };
    }
    if (!result.shared) {
      return {
        shared: false,
        why: result.why ?? "Share was tapped, but Instagram stayed on the post screen. Check Instagram before posting it again.",
        details,
        tapped: true,
      };
    }
    return { shared: true, details };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { shared: false, why: `${message} It may or may not have been posted: check Instagram.`, details };
  }
}
