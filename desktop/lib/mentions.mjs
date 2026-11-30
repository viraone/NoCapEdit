export const MAX_MENTIONS = 20;  // Instagram's limit for one Story

/** Usernames out of a string ("@a @b, c") or a list: no "@", lower case, valid, no repeats, at most MAX_MENTIONS. @param {unknown} raw @returns {{ handles: string[], bad: string[] }} */
export function cleanMentions(raw) {
  /** @type {string[]} */
  let pieces = [];
  if (typeof raw === "string") {
    pieces = raw.split(/[\s,;]+/);
  } else if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") {
        pieces.push(...item.split(/[\s,;]+/));
      }
    }
  }

  /** @type {string[]} */
  const handles = [];
  /** @type {string[]} */
  const bad = [];

  for (const piece of pieces) {
    if (piece === "") continue;
    const name = piece.replace(/^@+/, "").toLowerCase().replace(/\.+$/, "");
    if (/^[a-z0-9._]{1,30}$/.test(name) && !name.startsWith(".")) {
      if (handles.includes(name)) continue;
      if (handles.length >= MAX_MENTIONS) {
        bad.push(piece);
      } else {
        handles.push(name);
      }
    } else {
      bad.push(piece);
    }
  }

  return { handles, bad };
}

/** The one row in Instagram's mention list whose username is exactly this one. @template {{ id: string, text: string }} N @param {N[]} nodes @param {string} handle @returns {N | null} */
export function findMentionRow(nodes, handle) {
  const rows = nodes.filter(
    (node) => node.id === "row_user_username" && node.text.trim().toLowerCase() === handle.toLowerCase(),
  );
  return rows.length === 1 ? rows[0] : null;
}
