export const RECENT_KEY = "nocap.schedule.recent";
export const RECENT_MAX = 5;

export interface Recent {
  songs: { title: string; artist: string }[];
  words: string[];
}

function songKey(s: { title: string; artist: string }): string {
  return `${s.title.trim().toLowerCase()}|${s.artist.trim().toLowerCase()}`;
}

export function remember(
  recent: Recent,
  used: { song?: { title: string; artist: string } | null; words?: string },
): Recent {
  const songs = Array.isArray(recent.songs) ? recent.songs.slice() : [];
  const words = Array.isArray(recent.words) ? recent.words.slice() : [];

  const song = used.song;
  if (song && typeof song.title === "string" && typeof song.artist === "string") {
    const title = song.title.trim();
    const artist = song.artist.trim();
    if (title && artist) {
      const key = songKey({ title, artist });
      const filtered = songs.filter((s) => songKey(s) !== key);
      filtered.unshift({ title, artist });
      while (filtered.length > RECENT_MAX) filtered.pop();
      songs.splice(0, songs.length, ...filtered);
    }
  }

  if (typeof used.words === "string") {
    const word = used.words.trim();
    if (word) {
      const lower = word.toLowerCase();
      const filtered = words.filter((w) => w.trim().toLowerCase() !== lower);
      filtered.unshift(word);
      while (filtered.length > RECENT_MAX) filtered.pop();
      return { songs, words: filtered };
    }
  }

  return { songs, words };
}

export function parseRecent(text: string | null): Recent {
  const empty: Recent = { songs: [], words: [] };
  if (text === null) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return empty;
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return empty;
  const obj = parsed as Record<string, unknown>;

  const songs: { title: string; artist: string }[] = [];
  if (Array.isArray(obj.songs)) {
    for (const item of obj.songs) {
      if (typeof item !== "object" || item === null || Array.isArray(item)) continue;
      const s = item as Record<string, unknown>;
      if (typeof s.title !== "string" || typeof s.artist !== "string") continue;
      const title = s.title.trim();
      const artist = s.artist.trim();
      if (!title || !artist) continue;
      songs.push({ title, artist });
    }
  }

  const words: string[] = [];
  if (Array.isArray(obj.words)) {
    for (const item of obj.words) {
      if (typeof item !== "string") continue;
      const w = item.trim();
      if (!w) continue;
      words.push(w);
    }
  }

  return { songs: songs.slice(0, RECENT_MAX), words: words.slice(0, RECENT_MAX) };
}

export function readRecent(): Recent {
  if (typeof window === "undefined") return { songs: [], words: [] };
  try {
    return parseRecent(window.localStorage.getItem(RECENT_KEY));
  } catch {
    return { songs: [], words: [] };
  }
}

export function saveRecent(recent: Recent): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  } catch {
    // ignore
  }
}
