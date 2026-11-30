"use client";

import { useEffect, useRef, useState } from "react";
import { findPreview, type SongPreviewMatch } from "@/lib/schedule/songSearch";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "playing"; match: SongPreviewMatch }
  | { kind: "match"; match: SongPreviewMatch }
  | { kind: "nomatch" }
  | { kind: "error" };

export function SongPreview({ title, artist }: { title: string; artist: string }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const generationRef = useRef(0);

  const trimmedTitle = title.trim();
  const trimmedArtist = artist.trim();

  useEffect(() => {
    generationRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;
    }
  }, [trimmedTitle, trimmedArtist]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (controllerRef.current) {
        controllerRef.current.abort();
        controllerRef.current = null;
      }
    };
  }, []);

  if (!trimmedTitle || !trimmedArtist) return null;

  const handleClick = () => {
    if (state.kind === "playing") {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setState({ kind: "match", match: state.match });
      return;
    }

    if (state.kind === "loading") return;

    const gen = generationRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    setState({ kind: "loading" });

    findPreview(trimmedTitle, trimmedArtist, controller.signal).then(
      (match) => {
        if (gen !== generationRef.current || controller.signal.aborted) return;
        if (match) {
          // The app is cross-origin isolated: another site's audio loads only when asked for this way.
          const audio = new Audio();
          audio.crossOrigin = "anonymous";
          audio.src = match.url;
          audioRef.current = audio;
          audio.onended = () => {
            if (gen !== generationRef.current) return;
            audioRef.current = null;
            setState({ kind: "match", match });
          };
          audio.play().catch(() => {
            if (gen !== generationRef.current) return;
            audioRef.current = null;
            setState({ kind: "error" });
          });
          setState({ kind: "playing", match });
        } else {
          setState({ kind: "nomatch" });
        }
      },
      () => {
        if (gen !== generationRef.current || controller.signal.aborted) return;
        setState({ kind: "error" });
      },
    );
  };

  const buttonLabel =
    state.kind === "loading"
      ? "Looking…"
      : state.kind === "playing"
        ? "Stop"
        : "Hear it";

  return (
    <div className="mt-2 flex w-0 min-w-full flex-col gap-1">
      <button
        type="button"
        data-schedule-preview
        onClick={handleClick}
        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-left text-[13px] text-white hover:bg-white/10"
      >
        {buttonLabel}
      </button>
      {(state.kind === "match" || state.kind === "playing") && (
        <>
          <p className="text-[11px] text-white/40">
            Apple&apos;s 30-second preview: {state.match.title} by {state.match.artist}. Instagram may play a different part.
          </p>
          {state.match.artistDiffers && (
            <p className="rf-read-note rf-warn">
              Apple lists this as by {state.match.artist}. Put the first name in the Artist box, or Instagram may not match the song.
            </p>
          )}
        </>
      )}
      {state.kind === "nomatch" && (
        <p className="text-[11px] text-white/40">No preview found for that title and artist.</p>
      )}
      {state.kind === "error" && (
        <p className="text-[11px] text-white/40">Could not get a preview. Check the internet connection.</p>
      )}
    </div>
  );
}
