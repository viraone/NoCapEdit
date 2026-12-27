// Walks TikTok from its edit screen to its Post screen and types the caption. It stops there: the only
// things it ever taps are "Next" and the caption box, so it cannot post.
import { typeable } from "./phone.mjs";

/** @typedef {import("./phone.mjs").UiNode} UiNode */

const nextButton = (/** @type {UiNode[]} */ nodes) => nodes.find((n) => n.text === "Next");
const captionBox = (/** @type {UiNode[]} */ nodes) => nodes.find((n) => n.cls === "EditText");
const flat = (/** @type {string} */ text) => text.replace(/\s+/g, " ").trim();

/**
 * @param {{ look: () => Promise<UiNode[]>, tap: (n: UiNode) => Promise<unknown>, type: (text: string) => Promise<unknown>, space: () => Promise<unknown>, wait: (ms: number) => Promise<unknown>, cancelled: () => boolean }} phone
 * @param {string} caption
 * @returns {Promise<string[]>} what did not happen; empty when the caption is in the box exactly
 */
export async function walkTikTok(phone, caption) {
  const { lines, dropped } = typeable(caption);
  const want = lines.join("\n").trim();
  const problems = dropped.length ? [`These could not be typed, add them yourself: ${dropped.join(" ")}`] : [];
  const stop = (/** @type {string} */ why) => [...problems, why];

  const until = async (/** @type {(nodes: UiNode[]) => UiNode | undefined} */ pick) => {
    for (let i = 0; i < 8 && !phone.cancelled(); i++) {
      const found = pick(await phone.look());
      if (found) return found;
      await phone.wait(1000);
    }
    return undefined;
  };

  const first = await until((nodes) => captionBox(nodes) ?? nextButton(nodes));
  if (!first) {
    return stop(want ? "TikTok's Next button did not show. Tap Next and paste the caption yourself." : "TikTok's Next button did not show. Tap Next yourself.");
  }
  if (first.cls !== "EditText") await phone.tap(first);
  const box = await until(captionBox);
  if (!box) {
    return stop(want ? "TikTok's caption box did not show. Paste the caption yourself." : "TikTok's Post screen did not open. Tap Next yourself.");
  }
  if (!want) return problems;
  // An empty box shows TikTok's own hint. Anything else is somebody's words: leave them alone.
  if (!/^(add description.*)?$/i.test(box.text)) return stop("The caption box already had words in it, so nothing was typed.");

  await phone.tap(box);
  await phone.wait(1000);
  if (phone.cancelled()) return stop("Stopped before typing.");
  await phone.type(want);
  // A space after a last hashtag or mention, or its suggestion list stays over the buttons.
  if (/[#@]\S*$/.test(want)) await phone.space();
  await phone.wait(1500);
  const typed = captionBox(await phone.look());
  if (!typed || flat(typed.text) !== flat(want)) return stop("The caption in TikTok is not exactly yours. Read it before you post.");
  return problems;
}
