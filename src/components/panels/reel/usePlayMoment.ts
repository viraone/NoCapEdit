"use client";
import { useEffect, useState } from "react";
import { useEditor } from "@/store/editorStore";
import { engine } from "@/lib/playback/engine";
import { playStep, type MomentEdit } from "@/lib/recap/momentEdits";

export function usePlayMoment(): { playingId: string | null; play: (id: string, edit: MomentEdit) => void } {
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playingEdit, setPlayingEdit] = useState<MomentEdit | null>(null);

  const play = (id: string, edit: MomentEdit) => {
    if (playingId === id) {
      engine.pause();
      setPlayingId(null);
      setPlayingEdit(null);
      return;
    }
    const first = edit.pieces[0];
    if (!first) return;
    useEditor.getState().seek(first.start);
    engine.play();
    setPlayingId(id);
    setPlayingEdit(edit);
  };

  useEffect(() => {
    if (!playingId || !playingEdit) return;

    let done = false;
    const unsub = useEditor.subscribe(({ currentTime, isPlaying }) => {
      if (done) return;
      const step = playStep(playingEdit, currentTime);
      if (step === "pause") {
        done = true;
        engine.pause();
        setPlayingId(null);
        setPlayingEdit(null);
        return;
      }
      if (isPlaying && step && typeof step === "object") {
        useEditor.getState().seek(step.seek);
        return;
      }
      const firstStart = playingEdit.pieces[0]?.start ?? 0;
      const lastEnd = playingEdit.pieces[playingEdit.pieces.length - 1]?.end ?? 0;
      if (!isPlaying || currentTime < firstStart - 0.5 || currentTime > lastEnd + 0.5) {
        done = true;
        setPlayingId(null);
        setPlayingEdit(null);
      }
    });

    return () => unsub();
  }, [playingId, playingEdit]);

  return { playingId, play };
}
