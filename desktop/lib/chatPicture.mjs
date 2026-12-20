/** The longest data address accepted (about 2 MB of picture). */
export const PICTURE_MAX = 3_000_000;

/** True for no picture at all (undefined), or a data address of a JPEG, PNG or WebP picture that is not too long. @param {unknown} picture @returns {boolean} */
export function validPicture(picture) {
  if (picture === undefined) {
    return true;
  }
  if (typeof picture !== "string") {
    return false;
  }
  if (picture.length > PICTURE_MAX) {
    return false;
  }
  return /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(picture);
}

/** The messages with the picture put on the LAST user message, in the form the model reads pictures. @param {{role: string, content: string}[]} messages @param {string | undefined} picture @returns {{role: string, content: unknown}[]} */
export function attachPicture(messages, picture) {
  if (picture === undefined || picture === "") {
    return messages;
  }

  let lastUserIndex = -1;
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (msg.role === "user" && typeof msg.content === "string") {
      lastUserIndex = i;
    }
  }

  if (lastUserIndex === -1) {
    return messages;
  }

  const result = [...messages];
  const target = result[lastUserIndex];
  result[lastUserIndex] = {
    role: target.role,
    content: [
      { type: "text", text: target.content },
      { type: "image_url", image_url: { url: picture } },
    ],
  };
  return result;
}

/** A copy of the ask without its picture (for a model that must not be sent it). @template {object} T @param {T} ask @returns {T} */
export function withoutPicture(ask) {
  const copy = { ...ask };
  delete copy.picture;
  return copy;
}

/** Added to the facts for a model that was not sent the picture, so it does not pretend to see it. */
export const UNSEEN_NOTE =
  "\nThe picture mentioned above could NOT be sent to you. Say plainly that you cannot see it, and answer from the facts only.\n";

/**
 * The ask for a model that must not be sent the picture: no picture, and told so.
 * @template {{ facts: string, picture?: string }} T
 * @param {T} ask
 * @returns {T}
 */
export function askWithoutPicture(ask) {
  if (!ask.picture) return ask;
  return { ...withoutPicture(ask), facts: ask.facts + UNSEEN_NOTE };
}
