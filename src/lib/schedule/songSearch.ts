export interface SongSuggestion { title: string; artist: string }
export const MAX_SUGGESTIONS = 8;

/** Compares names: no accents, straight quotes, lower case, single spaces. */
function plain(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function songSearchUrl(artist: string): string {
  return (
    "https://itunes.apple.com/search?" +
    new URLSearchParams({
      term: artist.trim(),
      media: "music",
      entity: "song",
      attribute: "artistTerm",
      country: "US",
      limit: "40",
    }).toString()
  );
}

/** The name to put in the Artist box when this song is by the typed artist, else null. */
export function matchingArtist(artistName: string, typed: string): string | null {
  const q = plain(typed);
  if (!q) return null;

  const parts = artistName.split(/\s*,\s*|\s+&\s+/).filter(Boolean);

  if (plain(artistName) === q) return artistName;

  for (const part of parts) {
    if (plain(part) === q) return part;
  }

  if (plain(artistName).startsWith(q)) return artistName;

  for (const part of parts) {
    if (plain(part).startsWith(q)) return part;
  }

  return null;
}

export function suggestionsFrom(body: unknown, typed: string): SongSuggestion[] {
  if (body === null || typeof body !== "object") return [];
  const results = (body as { results?: unknown }).results;
  if (!Array.isArray(results)) return [];

  const out: SongSuggestion[] = [];
  const seen = new Set<string>();

  for (const row of results) {
    if (out.length >= MAX_SUGGESTIONS) break;
    if (row === null || typeof row !== "object") continue;
    const trackName = (row as { trackName?: unknown }).trackName;
    const artistName = (row as { artistName?: unknown }).artistName;
    if (typeof trackName !== "string" || typeof artistName !== "string") continue;

    const artist = matchingArtist(artistName, typed);
    if (artist === null) continue;

    const title = trackName.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').trim();
    const key = plain(title);
    if (seen.has(key)) continue;
    seen.add(key);

    out.push({ title, artist });
  }

  return out;
}

export async function searchSongs(
  artist: string,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<SongSuggestion[]> {
  const res = await fetcher(songSearchUrl(artist), { signal });
  if (!res.ok) throw new Error("The song search did not answer.");
  return suggestionsFrom(await res.json(), artist);
}
