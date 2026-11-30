// The Highlights on the account's own Instagram profile, worked out from the screen's nodes (parseUi).
// Reading only: nothing here taps anything.

/** @typedef {{ id: string, text: string, desc: string, x: number, y: number }} Node */

/** True when the screen is a profile with its header in view. */
export function onProfile(/** @type {Node[]} */ nodes) {
  return nodes.some((n) => n.id === "profile_header_container");
}

/**
 * The Highlights in view: each one's place in the row and its name. Instagram labels every picture
 * "…highlight story at column 3", which also tells two Highlights with one name apart.
 */
export function highlightsInView(/** @type {Node[]} */ nodes) {
  /** @type {{ column: number, name: string, y: number }[]} */
  const found = [];
  for (const picture of nodes) {
    const column = Number(picture.id === "avatar_image_view" ? (picture.desc.match(/highlight story at column (\d+)/i)?.[1] ?? 0) : 0);
    if (!column) continue;
    const label = nodes.find((n) => n.id === "username" && n.text.trim() !== "" && Math.abs(n.x - picture.x) < 70 && n.y > picture.y && n.y - picture.y < 220);
    if (label) found.push({ column, name: label.text.trim(), y: picture.y });
  }
  return found;
}

/**
 * The names in row order, each once, with how many Highlights carry it: the app can only add a Story
 * to a name that is one of a kind.
 */
export function highlightNames(/** @type {Map<number, string>} */ byColumn) {
  /** @type {{ name: string, count: number }[]} */
  const names = [];
  for (const [, name] of [...byColumn].sort((a, b) => a[0] - b[0])) {
    const same = names.find((n) => n.name.toLowerCase() === name.toLowerCase());
    if (same) same.count += 1;
    else names.push({ name, count: 1 });
  }
  return names;
}
