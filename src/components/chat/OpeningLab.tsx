"use client";

import { useMemo, useRef, useEffect, useState } from "react";
import type { BestPart } from "@/lib/chat/chatBridge";
import { useEditor } from "@/store/editorStore";
import { layoutClips, locateFrame, toSourceTime } from "@/lib/models/timeline";
import { playParts } from "@/lib/coach/playParts";
import { PLAYER } from "@/lib/coach/previewPlayer";
import { lengthOf } from "@/lib/coach/spanParts";
import type { Word, Span } from "@/lib/coach/editPiece";
import { OpeningAudition } from "@/components/chat/OpeningAudition";
import { WordEditor } from "@/components/chat/WordEditor";
import { openingItems } from "@/lib/coach/openingItems";
import { wordStates, takeOut, startAt, putBack, type WordState } from "@/lib/coach/wordCuts";
import { heardMarks } from "@/lib/coach/heardMarks";
import { grabFrames } from "@/lib/coach/grabFrames";

export function OpeningLab(props: {
  pick: BestPart;
  index: number;
  words: Word[];
  heard?: string;
  hookFirst: boolean;
  levels: number[];
  gaps: { start: number; end: number }[];
  banned: string[];
  disabled?: boolean;
  layout?: "panel" | "popup";
  tools: {
    applyPieces: (
      current: BestPart,
      next: BestPart["pieces"],
      opts: { pair: boolean; keepOut?: { start: number; end: number }[]; cleanStart?: number }
    ) => void;
    undoEdit: () => void;
    canUndoEdit: boolean;
  };
}) {
  const { pick, index, words, heard, hookFirst, levels, gaps, banned, disabled, layout = "panel", tools } = props;
  const project = useEditor((s) => s.project);
  const assetUrls = useEditor((s) => s.assetUrls);
  const stopRef = useRef<(() => void) | null>(null);
  const [stopKey, setStopKey] = useState(0);
  const [stills, setStills] = useState<Record<string, string>>({});

  useEffect(() => {
    return () => {
      if (stopRef.current) {
        stopRef.current();
      }
    };
  }, []);

  const sourceAt = (t: number) => {
    if (!project) {
      return null;
    }
    const layouts = layoutClips(project.clips);
    const loc = locateFrame(layouts, t);
    if (!loc) {
      return null;
    }
    const time = toSourceTime(loc.primary, t);
    const url = assetUrls[loc.primary.clip.assetId];
    if (!url) {
      return null;
    }
    return { url, time };
  };

  const items = useMemo(
    () => openingItems(pick.pieces, words, gaps, hookFirst, banned),
    [pick.pieces, words, gaps, hookFirst, banned]
  );

  const stillKey = items.map((it) => `${it.id}:${it.parts[0]?.start ?? 0}`).join("|");

  useEffect(() => {
    let cancelled = false;
    if (layout !== "popup" || !project || items.length === 0) {
      return;
    }
    const times = items.map((it) => (it.parts[0]?.start ?? 0) + 0.25);
    grabFrames(project, assetUrls, times, undefined, 240)
      .then((res) => {
        if (cancelled) {
          return;
        }
        const map: Record<string, string> = {};
        items.forEach((it, i) => {
          if (res[i]?.jpeg) {
            map[it.id] = res[i].jpeg;
          }
        });
        setStills(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [layout, project, assetUrls, stillKey, items]);

  const onUse = (id: string) => {
    const item = items.find((it) => it.id === id);
    if (item && item.pieces) {
      // Only a line that was not already in the pick needs cleaning.
      const cleanStart = item.pieces.find((p) => !pick.pieces.some((q) => q.start === p.start))?.start;
      tools.applyPieces(pick, item.pieces, { pair: false, cleanStart });
    }
  };

  const piece = pick.pieces[index];

  const states = useMemo(() => {
    if (!piece) {
      return [];
    }
    return wordStates(words, piece, levels.some((v) => v > 0) ? levels : []);
  }, [words, piece, levels]);

  const marks = useMemo(() => {
    const found = heardMarks(states.map((s) => s.word.text), heard ?? "");
    // compared with every word, so one just taken out is not shown again as "heard"
    return { ...found, changed: found.changed.map((c, i) => (states[i].removed ? null : c)) };
  }, [states, heard]);

  const next = (span: Span) =>
    pick.pieces.map((p, i) =>
      i === index ? { ...p, start: span.start, end: span.end, cuts: span.cuts } : p
    );

  const keep = (list: WordState[]) =>
    list.map((s) => ({ start: s.word.start, end: s.word.end }));

  const onTakeOut = (i: number) => {
    if (!piece) {
      return;
    }
    tools.applyPieces(pick, next(takeOut(piece, states[i])), {
      pair: true,
      keepOut: keep([...states.filter((s) => s.removed), states[i]]),
    });
  };

  const onStartAt = (i: number) => {
    if (!piece) {
      return;
    }
    tools.applyPieces(pick, next(startAt(piece, states[i])), {
      pair: true,
      keepOut: keep([...states.slice(0, i), ...states.filter((s) => s.removed)]),
    });
  };

  const onPutBack = (i: number) => {
    if (!piece) {
      return;
    }
    tools.applyPieces(pick, next(putBack(piece, states[i])), { pair: false });
  };

  const onPlayStart = () => {
    if (stopRef.current) {
      stopRef.current();
    }
    PLAYER.getState().setPlaying(false);
  };

  const onHear = (i: number) => {
    if (!piece) {
      return;
    }
    if (stopRef.current) {
      stopRef.current();
    }
    setStopKey((k) => k + 1);
    const c = states[i].cut;
    const rawParts = [
      { start: Math.max(piece.start, c.start - 1), end: c.start },
      { start: c.end, end: Math.min(piece.end, c.end + 1) },
    ];
    const parts = rawParts.filter((p) => p.end - p.start >= 0.05);
    stopRef.current = playParts(PLAYER, parts, () => {});
  };

  if (!piece) {
    return null;
  }

  const cuts = piece.cuts ?? [];
  const seconds = lengthOf(piece);
  const canUndo = tools.canUndoEdit;
  const onUndo = tools.undoEdit;

  return (
    <div className={layout === "popup" ? "flex flex-col gap-6" : "flex flex-col gap-3"}>
      <OpeningAudition
        items={items}
        onUse={onUse}
        sourceAt={sourceAt}
        disabled={disabled}
        onPlayStart={onPlayStart}
        stopKey={stopKey}
        layout={layout}
        stills={stills}
      />
      <WordEditor
        states={states}
        marks={marks}
        cuts={cuts}
        seconds={seconds}
        canUndo={canUndo}
        onUndo={onUndo}
        disabled={disabled}
        onTakeOut={onTakeOut}
        onStartAt={onStartAt}
        onPutBack={onPutBack}
        onHear={onHear}
        layout={layout}
      />
    </div>
  );
}
