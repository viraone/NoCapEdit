// The comics whose Instagram handles the user has checked (~/.config/nocap-edit/comics.json).
// A wrong handle tags a stranger, so only an exact name finds one.
const HANDLE = /^[a-z0-9._]{1,30}$/;
const key = (name) => String(name ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** The saved list, or null when the text is not one, so that it is never written over. */
export function comicsFrom(text) {
  try {
    const list = JSON.parse(text).comics;
    return Array.isArray(list) ? list.filter((c) => c && typeof c === "object") : null;
  } catch {
    return null;
  }
}

/** The one handle saved under this name, or "" when there is none or the list disagrees with itself. */
export function handleFor(book, name) {
  const found = new Set(book.filter((c) => key(c.name) === key(name) && HANDLE.test(c.handle)).map((c) => c.handle));
  return key(name) && found.size === 1 ? [...found][0] : "";
}

/** The list with what the user just checked. An unchanged entry is left as it was. */
export function withConfirmed(book, confirmed, day) {
  let next = book;
  for (const c of Array.isArray(confirmed) ? confirmed.slice(0, 10) : []) {
    const name = typeof c?.name === "string" ? c.name.trim() : "";
    if (!key(name) || name.length > 60 || typeof c.handle !== "string" || !HANDLE.test(c.handle)) continue;
    if (handleFor(next, name) === c.handle) continue;
    const city = typeof c.city === "string" ? c.city.slice(0, 40) : "";
    next = [...next.filter((old) => key(old.name) !== key(name)), { name, handle: c.handle, city, confirmed: day }];
  }
  return next;
}
