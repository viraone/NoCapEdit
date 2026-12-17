"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { VideoProject } from "@/lib/models/project";
import { clipFacts } from "@/lib/edit/clipFacts";
import type { ClipFacts } from "@/lib/edit/clipFacts";
import {
  uncaptionedWords,
  clipEdges,
  summarizeLevels,
  clipOwnLevels,
} from "@/lib/edit/clipInsights";
import type { HeardWord, ClipEdges } from "@/lib/edit/clipInsights";
import { sourceUsage } from "@/lib/edit/sourceUsage";
import type { SourceUsage } from "@/lib/edit/sourceUsage";
import { listenVideo, transcriptKey } from "@/lib/coach/listenVideo";
import { getTranscript, getPeaks } from "@/lib/storage/db";
import { ensurePeaks } from "@/lib/media/peaksBackfill";

export interface ClipInsights {
  facts: ClipFacts | null;
  /** null = not known yet (no saved transcript that matches this project as it is now). */
  heard: HeardWord[] | null;
  /** Words spoken under this clip that no caption shows; [] when heard is null. */
  missing: HeardWord[];
  /** Edge checks; null when heard is null. */
  edges: ClipEdges | null;
  /** The clip's own sound as 40 bins 0..1, or null when it has no sound or the peaks are not stored. */
  levels: number[] | null;
  silent: boolean;
  usage: SourceUsage | null;
  listen: { state: "idle" | "running" | "failed"; message: string };
  startListening: () => void;
}

function flattenWords(
  cues: { words?: { start: number; end: number; text: string }[] }[]
): HeardWord[] {
  const out: HeardWord[] = [];
  for (const cue of cues) {
    const words = cue.words ?? [];
    for (const w of words) out.push({ text: w.text, start: w.start, end: w.end });
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

export function useClipInsights(project: VideoProject, clipId: string): ClipInsights {
  const facts = useMemo(
    () => clipFacts(project, clipId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [project.clips, project.cues, clipId]
  );

  const [heard, setHeard] = useState<HeardWord[] | null>(null);
  const [levels, setLevels] = useState<number[] | null>(null);
  const [listen, setListen] = useState<{ state: "idle" | "running" | "failed"; message: string }>({
    state: "idle",
    message: "",
  });

  const latestKey = useRef<string>(transcriptKey(project));
  const currentKey = transcriptKey(project);
  useEffect(() => {
    latestKey.current = currentKey;
  });

  // Load stored transcript.
  useEffect(() => {
    let cancelled = false;
    const key = transcriptKey(project);
    getTranscript(project.id)
      .then((record) => {
        if (cancelled) return;
        if (!record || record.key !== key) {
          setHeard(null);
          return;
        }
        const words = flattenWords(record.cues);
        setHeard(words.length > 0 ? words : null);
      })
      .catch(() => {
        if (!cancelled) setHeard(null);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.clips, project.cues, clipId]);

  // Load peaks for the clip's own sound.
  useEffect(() => {
    if (!facts || facts.soundSource === "none") {
      Promise.resolve().then(() => setLevels(null));
      return;
    }
    const clip = project.clips.find((c) => c.id === clipId);
    if (!clip) {
      Promise.resolve().then(() => setLevels(null));
      return;
    }
    const asset = clip.audioAssetId ?? clip.assetId;
    let cancelled = false;
    (async () => {
      try {
        await ensurePeaks(asset);
        const p = await getPeaks(asset);
        if (cancelled) return;
        if (!p) {
          setLevels(null);
          return;
        }
        setLevels(clipOwnLevels(p.peaks, p.perSecond, clip.inPoint, clip.outPoint, 40));
      } catch {
        if (!cancelled) setLevels(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.clips, project.cues, clipId]);

  const missing = useMemo<HeardWord[]>(() => {
    if (!heard || !facts) return [];
    return uncaptionedWords(heard, project.cues, facts.start, facts.end);
  }, [heard, facts, project.cues]);

  const edges = useMemo<ClipEdges | null>(() => {
    if (!heard || !facts) return null;
    return clipEdges(heard, facts.start, facts.end);
  }, [heard, facts]);

  const silent = useMemo(() => (levels ? summarizeLevels(levels).silent : false), [levels]);

  const usage = useMemo<SourceUsage | null>(() => {
    const clip = project.clips.find((c) => c.id === clipId);
    if (!clip) return null;
    return sourceUsage(project.clips, clip.assetId);
  }, [project.clips, clipId]);

  const startListening = () => {
    if (listen.state === "running") return;
    const startKey = transcriptKey(project);
    setListen({ state: "running", message: "" });
    listenVideo(project, {
      ignoreCues: true,
      onProgress: (message) => {
        setListen({ state: "running", message });
      },
    })
      .then((cues) => {
        if (latestKey.current !== startKey) {
          setListen({ state: "idle", message: "" });
          return;
        }
        const words = flattenWords(cues);
        if (words.length === 0) {
          setListen({ state: "failed", message: "No words were found." });
          return;
        }
        setHeard(words);
        setListen({ state: "idle", message: "" });
      })
      .catch(() => {
        if (latestKey.current !== startKey) {
          setListen({ state: "idle", message: "" });
          return;
        }
        setListen({ state: "failed", message: "Listening did not finish." });
      });
  };

  return { facts, heard, missing, edges, levels, silent, usage, listen, startListening };
}
