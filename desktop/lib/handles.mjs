// @ts-check
// The Instagram handles suggested under "Tag people": checking the settings file and whatever the open mic
// app answers, and keeping everyone seen before (its sign-up list is emptied every week).

/** @typedef {{ name: string, handle: string }} Person */

export const MOST = 3000;

/** The settings file: where to ask, and the secret sent there. Null unless both are sound. @param {string} text */
export function handlesSettings(text) {
  try {
    const { url, key } = JSON.parse(text);
    if (typeof url !== "string" || typeof key !== "string") return null;
    const at = new URL(url);
    if (at.protocol !== "https:" || at.username || at.password) return null;
    if (!/^[\x21-\x7e]{32,200}$/.test(key)) return null;
    return { url: at.href, key };
  } catch {
    return null;
  }
}

/** Only names and real-looking usernames, one entry per handle. @param {unknown} raw @returns {Person[]} */
export function peopleFrom(raw) {
  /** @type {Map<string, Person>} */
  const seen = new Map();
  for (const row of Array.isArray(raw) ? raw : []) {
    const handle = typeof row?.handle === "string" ? row.handle.toLowerCase() : "";
    if (!/^[a-z0-9._]{1,30}$/.test(handle) || seen.has(handle)) continue;
    const name = typeof row.name === "string" ? row.name.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 80) : "";
    seen.set(handle, { name, handle });
  }
  return [...seen.values()].slice(0, MOST);
}

/** The newest answer first, then everyone remembered who is not in it. @param {Person[]} fresh @param {Person[]} remembered */
export function remembering(fresh, remembered) {
  return peopleFrom([...fresh, ...remembered]);
}
