import { closeArtist } from "./closeArtist";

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

  if (out.length > 0) return out;

  for (const row of results) {
    if (out.length >= MAX_SUGGESTIONS) break;
    if (row === null || typeof row !== "object") continue;
    const trackName = (row as { trackName?: unknown }).trackName;
    const artistName = (row as { artistName?: unknown }).artistName;
    if (typeof trackName !== "string" || typeof artistName !== "string") continue;

    const artist = closeArtist(artistName, typed);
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

export interface SongPreviewMatch {
  title: string;
  artist: string;
  url: string;
  artistDiffers: boolean;
}

function normalizeForCompare(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase()
    .replace(/\$/g, "s")
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function stripFeat(s: string): string {
  return s
    .replace(/\s*\(feat\.[^)]*\)/gi, "")
    .replace(/\s*\(with[^)]*\)/gi, "")
    .trim();
}

export function previewFrom(
  json: unknown,
  title: string,
  artist: string,
): SongPreviewMatch | null {
  if (json === null || typeof json !== "object") return null;
  const results = (json as { results?: unknown }).results;
  if (!Array.isArray(results)) return null;

  const wantedTitle = normalizeForCompare(stripFeat(title));
  const wantedArtist = normalizeForCompare(artist);

  if (!wantedTitle || !wantedArtist) return null;

  let fallback: SongPreviewMatch | null = null;

  for (const row of results) {
    if (row === null || typeof row !== "object") continue;
    const trackName = (row as { trackName?: unknown }).trackName;
    const artistName = (row as { artistName?: unknown }).artistName;
    const previewUrl = (row as { previewUrl?: unknown }).previewUrl;

    if (typeof trackName !== "string" || typeof artistName !== "string" || typeof previewUrl !== "string") continue;
    if (!previewUrl.startsWith("https://")) continue;

    const normalizedTrack = normalizeForCompare(stripFeat(trackName));
    if (normalizedTrack !== wantedTitle) continue;

    const normalizedArtist = normalizeForCompare(artistName);
    const trackNameFull = normalizeForCompare(trackName);

    if (normalizedArtist.includes(wantedArtist)) {
      return {
        title: trackName,
        artist: artistName,
        url: previewUrl,
        // "Pitbull & Kesha": Instagram lists the first name, so only that one is safe to type.
        artistDiffers: !normalizedArtist.replace(/^the /, "").startsWith(wantedArtist.replace(/^the /, "")),
      };
    }

    if (!fallback && trackNameFull.includes(wantedArtist)) {
      fallback = {
        title: trackName,
        artist: artistName,
        url: previewUrl,
        artistDiffers: true,
      };
    }
  }

  return fallback;
}

export async function findPreview(
  title: string,
  artist: string,
  signal?: AbortSignal,
): Promise<SongPreviewMatch | null> {
  const term = `${title.trim()} ${artist.trim()}`.trim();
  const url =
    "https://itunes.apple.com/search?" +
    new URLSearchParams({
      term,
      media: "music",
      entity: "song",
      country: "US",
      limit: "15",
    }).toString();

  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error("The song search did not answer.");
  return previewFrom(await res.json(), title, artist);
}
