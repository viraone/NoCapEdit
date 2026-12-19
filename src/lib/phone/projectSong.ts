// A picture post is silent, so the project's music only goes with it as a song picked from Instagram.
// This reads "Artist - Title.mp3" off the music file for the Song and Artist boxes. Instagram adds only
// an exact match, and anything that does not read clearly is left for the user to type.

type Song = { name: string; volume: number } | null | undefined;

/** The name of the music the open project plays, or null when it plays none. The first track wins when both play. */
export function projectMusicName(project: { music?: Song; music2?: Song } | null | undefined): string | null {
  return [project?.music, project?.music2].find((m) => m && m.volume > 0)?.name ?? null;
}

/** "Kanye West - Home (Official Audio).mp3" gives that artist and "Home"; a remix or live tag is kept. */
export function songFromFileName(name: string | null): { title: string; artist: string } | null {
  if (!name) return null;
  const parts = name
    .replace(/\.(mp3|m4a|wav|aac|ogg|flac|mp4|mov|webm)$/i, "")
    .replace(/\s*[([][^()[\]]*\b(official|video|audio|lyrics?|visuali[sz]er|original|hd|hq|4k)\b[^()[\]]*[)\]]/gi, "")
    .split(/\s+[-–—]\s+/)
    .map((part) => part.trim());
  const [artist, title] = parts;
  return parts.length === 2 && artist && title && !/^\d+$/.test(artist) ? { title, artist } : null;
}
