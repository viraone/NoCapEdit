// Which of the places Instagram lists is the one typed. It ends up on a public post, so it stays strict:
// the exact name, or, failing that, the only place whose name goes on from the typed words
// ("Rickshaw Restaurant" is "Rickshaw Restaurant and Lounge"). Two that could be meant is nobody's pick.

const plain = (/** @type {string} */ name) => name.toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, " ").trim();
const quoted = (/** @type {string[]} */ names) => names.slice(0, 4).map((n) => `"${n}"`).join(", ");

/**
 * @param {string[]} titles the place names on screen, in Instagram's order
 * @param {string} typed
 * @returns {{ ok: true, index: number } | { ok: false, why: string }}
 */
export function pickVenue(titles, typed) {
  const wanted = plain(typed);
  const all = titles.map((title, index) => ({ title: title.trim(), name: plain(title), index }));
  const exact = all.filter((t) => t.name === wanted);
  if (exact.length === 1) return { ok: true, index: exact[0].index };
  if (exact.length > 1) return { ok: false, why: `Instagram lists ${exact.length} places called "${typed}", so none was picked.` };
  // One word ("Rickshaw") says too little to stand for a longer name.
  const longer = wanted.includes(" ")
    ? all.filter((t) => t.name.startsWith(wanted) && /^[ ,(:|–-]/.test(t.name.slice(wanted.length)))
    : [];
  if (longer.length === 1) return { ok: true, index: longer[0].index };
  if (longer.length > 1) {
    return { ok: false, why: `More than one place could be "${typed}": ${quoted(longer.map((t) => t.title))}. Type the full name of the one you mean.` };
  }
  const listed = all.map((t) => t.title).filter(Boolean);
  const offer = listed.length ? ` Instagram listed ${quoted(listed)}. Type one of those names in full.` : "";
  return { ok: false, why: `Instagram has no location called "${typed}".${offer}` };
}
