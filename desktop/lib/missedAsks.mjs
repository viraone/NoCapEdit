/**
 * @typedef {Object} MissedItem
 * @property {string} asked
 * @property {string} why
 */

export const MISSED_MAX_TOKENS = 900;

/**
 * @param {unknown} a
 * @returns {boolean}
 */
export function validMissedAsk(a) {
  if (typeof a !== "object" || a === null) {
    return false;
  }
  const ask = /** @type {any} */ (a);
  if (typeof ask.message !== "string") {
    return false;
  }
  const trimmed = ask.message.trim();
  if (trimmed.length < 1 || trimmed.length > 8000) {
    return false;
  }
  if (!Array.isArray(ask.steps)) {
    return false;
  }
  if (ask.steps.length < 1 || ask.steps.length > 40) {
    return false;
  }
  for (const step of ask.steps) {
    if (typeof step !== "string") {
      return false;
    }
    if (step.length < 1 || step.length > 400) {
      return false;
    }
  }
  if (ask.refused !== undefined) {
    if (!Array.isArray(ask.refused)) {
      return false;
    }
    if (ask.refused.length > 20) {
      return false;
    }
    for (const r of ask.refused) {
      if (typeof r !== "string") {
        return false;
      }
      if (r.length > 400) {
        return false;
      }
    }
  }
  return true;
}

/**
 * @param {unknown} message
 * @returns {boolean}
 */
export function worthChecking(message) {
  if (typeof message !== "string") {
    return false;
  }
  const trimmed = message.trim();
  if (trimmed.length >= 400) {
    return true;
  }
  const lines = trimmed.split("\n").filter((line) => line.trim().length > 0);
  return lines.length >= 5;
}

export const MISSED_SYSTEM =
  "You compare what a video producer asked for with the edit plan an app made from it. List only what the producer asked for that no step of the plan does, or that a step does only partly (then say what is missing). Reply with only a JSON array and no other text: [{\"asked\":\"their request in a few of their words\",\"why\":\"one short plain sentence\"}]. Reply [] when everything is covered. Do not suggest new steps. A step may say the same thing in other words: \"Make captions\" covers transcribing; \"Keep only N parts\" covers every keep and cut whose times match the kept parts; \"Shorten long pauses\" and \"Cut ums and uhs\" cover removing pauses, silence and filler words; \"Louder, even sound\" covers normalising the voice. Facts about the app to use as the reason: a step \"Show the whole picture from A to B\" counts as doing an ask to keep something fully visible / not cropped / scaled to fit between those times (a time-lapse's clock and meter, a logo or closing card): do not list it; its times only say where the picture is framed, the lengths of parts come from the \"Keep only\" step alone; what the app still cannot do is zoom IN or move the picture for one stretch only, or put a colour behind it (the bars stay black), cannot give captions a shadow, cannot choose an exact font or size in pixels, and on TikTok music is added inside TikTok. Do not list the total length of the video: the app shows that itself. Do not list anything under Already reported. A step that reads \"Bring back the words cut off at the start\", \"Bring back the words cut out at <time>\" or \"Bring back the words cut off at the end\" covers an ask to start cleanly on a sentence, to not start mid-sentence, to keep a full sentence without dropping words at about that time, or to let the last line finish: do not list those asks when such a step is there for that place. A step that cuts a part by its words (\"Cut the part ...\", \"Cut from ... to ...\") also removes the captions of every word in that part: an ask to remove a stray caption that sits inside that part is covered, do not list it. When a step shows the whole picture on the whole video of a vertical video, the picture sits in the middle with dark bars above and below it, so a banner at the top and captions low on the screen are then in those bars: an ask to keep the banner in the top bar or the captions in the dark bottom bar is covered by that step, do not list it. When the producer offers a choice (\"either A or B\") and a step does one of the two, the other one is not missing: do not list it. A step that reads \"Keep only the parts you named, found in what is said: ...\" covers every ask to keep, cut, remove or skip something that is said, to start and end on whole sentences, and the length asked for (the app reports the length itself): do not list those.";

// "Keep the exact same framing, banner and styling, and fix…" asks for no step, yet it came back listed as missed.
const KEEP_SAME = /^\s*keep\b[^\n]*?\bsame\b[^\n]*?\b(?=fix\b)/im;

/**
 * @param {string} message
 * @param {string[]} steps
 * @param {string[] | undefined} refused
 * @returns {{role: string, content: string}[]}
 */
export function missedMessages(message, steps, refused) {
  message = message.replace(KEEP_SAME, "");
  let content = "The producer asked:\n" + message + "\n\nSteps in the plan:\n";
  content += steps.map((step) => "- " + step).join("\n");
  if (refused && refused.length > 0) {
    content += "\n\nAlready reported:\n";
    content += refused.map((text) => "- " + text).join("\n");
  }
  return [
    { role: "system", content: MISSED_SYSTEM },
    { role: "user", content }
  ];
}

/**
 * @param {unknown} reply
 * @returns {MissedItem[] | null}
 */
export function parseMissed(reply) {
  if (typeof reply !== "string") {
    return null;
  }
  const first = reply.indexOf("[");
  const last = reply.lastIndexOf("]");
  if (first === -1 || last === -1 || last < first) {
    return null;
  }
  const slice = reply.slice(first, last + 1);
  let parsed;
  try {
    parsed = JSON.parse(slice);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) {
    return null;
  }
  if (parsed.length === 0) {
    return [];
  }
  const items = [];
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const asked = item.asked;
    const why = item.why;
    if (typeof asked !== "string" || typeof why !== "string") {
      continue;
    }
    const trimmedAsked = asked.trim();
    const trimmedWhy = why.trim();
    if (trimmedAsked.length === 0 || trimmedWhy.length === 0) {
      continue;
    }
    items.push({
      asked: trimmedAsked.slice(0, 160),
      why: trimmedWhy.slice(0, 200)
    });
    if (items.length >= 12) {
      break;
    }
  }
  if (items.length === 0) {
    return null;
  }
  return items;
}
