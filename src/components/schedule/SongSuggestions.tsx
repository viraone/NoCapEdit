"use client";

import { useEffect, useState } from "react";
import { searchSongs, type SongSuggestion } from "@/lib/schedule/songSearch";

export function SongSuggestions({ artist, song, onPick }: { artist: string; song: string; onPick: (s: SongSuggestion) => void }) {
  const q = artist.trim();
  const wanted = q.length >= 2 && song.trim() === "";
  const [found, setFound] = useState<{ q: string; songs: SongSuggestion[]; failed: boolean } | null>(null);

  useEffect(() => {
    if (!wanted) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchSongs(q, controller.signal).then(
        (songs) => setFound({ q, songs, failed: false }),
        () => {
          if (!controller.signal.aborted) setFound({ q, songs: [], failed: true });
        },
      );
    }, 600);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, wanted]);

  if (!wanted) return null;

  const current = found && found.q === q ? found : null;

  return (
    <div data-song-suggestions className="mt-2 flex w-0 min-w-full flex-col gap-1">
      {!current ? (
        <p className="text-xs text-white/60">Looking for songs…</p>
      ) : current.failed ? (
        <p className="text-xs text-white/60">Song suggestions are not available right now. Type the song yourself.</p>
      ) : current.songs.length === 0 ? (
        <p className="text-xs text-white/60">No songs found for that artist.</p>
      ) : (
        <>
          {current.songs.map((s) => (
            <button
              type="button"
              key={s.title}
              data-song-suggestion
              onClick={() => onPick(s)}
              className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-left text-[13px] text-white hover:bg-white/10"
            >
              <span className="min-w-0 truncate">{s.title}</span>
              <span className="shrink-0 text-white/50">{s.artist}</span>
            </button>
          ))}
          <p className="text-[11px] text-white/40">From Apple&apos;s iTunes search. Instagram may list a title differently.</p>
        </>
      )}
    </div>
  );
}
