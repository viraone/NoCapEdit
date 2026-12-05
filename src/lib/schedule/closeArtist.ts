// Song suggestions when the artist is one slip away ("2pacc" for 2Pac). Apple's search forgives the slip,
// so its answers are there; this decides which of their artists was meant. Only used to list songs to pick
// from: nothing is filled in or posted without a tap.

/** Names shorter than this are not guessed at: one letter turns them into somebody else. */
const SHORTEST = 4;

const plain = (name: string) => name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** True when one letter added, dropped, changed or swapped with its neighbour turns `a` into `b`. */
export function oneSlip(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  if (b.length > a.length) return b.slice(i + 1) === a.slice(i);
  return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

/** The artist in `artistName` (alone or one of several) that `typed` is one slip from, or null. */
export function closeArtist(artistName: string, typed: string): string | null {
  const wanted = plain(typed);
  if (wanted.length < SHORTEST) return null;
  const names = [artistName, ...artistName.split(/\s*,\s*|\s+&\s+/)].filter(Boolean);
  return names.find((name) => oneSlip(plain(name), wanted)) ?? null;
}
