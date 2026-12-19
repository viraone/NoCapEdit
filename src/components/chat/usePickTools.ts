"use client";

import { useState, useMemo, useRef } from "react";
import { useEditor } from "@/store/editorStore";
import { useTimelineSound } from "@/lib/coach/useQuietGaps";
import { cleanPick } from "@/lib/coach/cleanCuts";
import { cleanOne } from "@/lib/coach/cleanOne";
import { lengthVersions, type LengthVersion } from "@/lib/coach/lengthVersions";
import type { Swap } from "@/lib/coach/captionFix";
import { swapWords } from "@/lib/coach/captionFix";
import { editedPick } from "@/lib/coach/editedPick";
import { sectionChoices } from "@/lib/coach/sectionChoices";
import { hookIndex } from "@/lib/coach/hookView";
import { fitWords } from "@/lib/coach/fitWords";
import type { BestPart } from "@/lib/chat/chatBridge";
import type { Span, Word } from "@/lib/coach/editPiece";
import type { CaptionCue } from "@/lib/models/project";

export function usePickTools<L extends { start: number; end: number; text: string; words?: Word[] }>(args: {
  answer: BestPart | null;
  spans: Span[] | null;
  shown: BestPart | null;
  setAnswer: (p: BestPart) => void;
  setSpans: (s: Span[] | null) => void;
  setLines: (f: (lines: L[]) => L[]) => void;
  words: Word[];
  range: { min: number; max: number };
  videoSeconds: number;
  extraBanned: string[];
  hookFirst: boolean;
  resetOrder: () => void;
}) {
  const {
    answer,
    spans,
    shown,
    setAnswer,
    setSpans,
    setLines,
    words,
    range,
    videoSeconds,
    extraBanned,
    hookFirst,
    resetOrder,
  } = args;

  const { levels, gaps } = useTimelineSound(0, videoSeconds);

  const [done, setDone] = useState<{
    produced: BestPart;
    before: BestPart;
    startsMoved: number;
    endsMoved: number;
    secondsSaved: number;
  } | null>(null);

  const editStack = useRef<{
    answer: BestPart;
    lines: L[] | null;
    cues: CaptionCue[];
  }[]>([]);
  const [canUndoEdit, setCanUndoEdit] = useState(false);

  const cleaned = useMemo(() => {
    if (!done) return null;
    if (answer === done.produced && spans === null) return done;
    return null;
  }, [done, answer, spans]);

  const fit = (before: BestPart, after: BestPart) => {
    const pairs: [Span, Span][] = [];
    const len = Math.min(before.pieces.length, after.pieces.length);
    for (let i = 0; i < len; i++) {
      pairs.push([before.pieces[i], after.pieces[i]]);
    }
    const apply = <T extends { start: number; end: number; text: string; words?: Word[] }>(cues: T[]) =>
      pairs.reduce((c, [b, a]) => fitWords(c, b, a), cues);

    setLines(apply);

    const st = useEditor.getState();
    if (st.project && apply(st.project.cues) !== st.project.cues) {
      st.beginTransaction();
      st.update((p) => {
        p.cues = apply(p.cues);
      });
      st.endTransaction();
    }
  };

  const cleanFresh = (reply: BestPart): BestPart => {
    editStack.current = [];
    setCanUndoEdit(false);
    const result = cleanPick(reply, gaps, videoSeconds, range);
    if (result.changed) {
      fit(reply, result.pick);
      setDone({
        produced: result.pick,
        before: reply,
        startsMoved: result.startsMoved,
        endsMoved: result.endsMoved,
        secondsSaved: result.secondsSaved,
      });
    }
    return result.pick;
  };

  const canCleanResult = useMemo(() => {
    if (!shown) return null;
    if (cleaned) return null;
    return cleanPick(shown, gaps, videoSeconds, range);
  }, [shown, cleaned, gaps, videoSeconds, range]);

  const canClean = canCleanResult !== null && canCleanResult.changed;
  const secondsToSave = canCleanResult ? canCleanResult.secondsSaved : 0;

  const clean = () => {
    if (!shown) return;
    const result = cleanPick(shown, gaps, videoSeconds, range);
    if (result.changed) {
      fit(shown, result.pick);
      setAnswer(result.pick);
      setSpans(null);
      setDone({
        produced: result.pick,
        before: shown,
        startsMoved: result.startsMoved,
        endsMoved: result.endsMoved,
        secondsSaved: result.secondsSaved,
      });
    }
  };

  const cleanChoice = (before: BestPart, start: number): BestPart => {
    const result = cleanOne(before, start, gaps, videoSeconds, range);
    if (!result.changed) return before;
    fit(before, result.pick);
    setDone({
      produced: result.pick,
      before,
      startsMoved: result.startsMoved,
      endsMoved: result.endsMoved,
      secondsSaved: result.secondsSaved,
    });
    return result.pick;
  };

  const undo = () => {
    if (cleaned) {
      setAnswer(cleaned.before);
      setSpans(null);
      setDone(null);
    }
  };

  const [ver, setVer] = useState<{
    base: BestPart;
    produced: BestPart;
    id: LengthVersion["id"];
  } | null>(null);

  const verValid = ver !== null && answer === ver.produced && spans === null;
  const base = verValid ? ver.base : shown;

  const extras = useMemo(() => {
    if (!base) return [];
    return ["Why", "Proof", "Ending"].flatMap((name) =>
      sectionChoices(words, name, base.pieces, 2, extraBanned)
    );
  }, [base, words, extraBanned]);

  const opening = useMemo(() => {
    if (!base) return 0;
    if (hookFirst && hookIndex(base.pieces) >= 1) {
      return hookIndex(base.pieces);
    }
    return 0;
  }, [base, hookFirst]);

  const versions = useMemo(() => {
    if (!base) return [];
    return lengthVersions(base.pieces, extras, range, opening);
  }, [base, extras, range, opening]);

  const chosen = verValid ? ver.id : "tight";

  const choose = (id: LengthVersion["id"]) => {
    if (!base) return;
    const v = versions.find((x) => x.id === id);
    if (!v) return;

    let produced: BestPart;
    if (id === "tight") {
      produced = base;
    } else {
      const pre = { ...base, pieces: v.pieces };
      const cleanedPickResult = cleanPick(pre, gaps, videoSeconds, range);
      const cleanedPick = cleanedPickResult.pick;
      fit(pre, cleanedPick);
      const fitted = cleanedPick.pieces.reduce(
        (ws, a, i) => fitWords(ws, v.pieces[i], a),
        words
      );
      produced = editedPick(
        { ...base, pieces: cleanedPick.pieces.map((p) => ({ ...p, end: p.end + 1 })) },
        cleanedPick.pieces.map((p) => ({ start: p.start, end: p.end, cuts: p.cuts })),
        fitted,
        range
      );
    }

    setAnswer(produced);
    setSpans(null);
    setVer({ base, produced, id });
    resetOrder();
  };

  const fixCaption = (index: number, swaps: Swap[]) => {
    if (!shown || !answer) return;
    const span = shown.pieces[index];
    const apply = <T extends { start: number; end: number; text: string; words?: Word[] }>(cues: T[]) =>
      swaps.reduce((c, s) => swapWords(c, span, [s]), cues);

    setLines(apply);

    const st = useEditor.getState();
    st.beginTransaction();
    st.update((p) => {
      p.cues = apply(p.cues);
    });
    st.endTransaction();

    const next: BestPart = {
      ...answer,
      pieces: answer.pieces.map((piece, i) => {
        if (i !== index) return piece;
        const applied = apply([{ start: span.start, end: span.end, text: answer.pieces[index].words }]);
        return {
          ...piece,
          words: applied[0].text,
        };
      }),
    };
    next.words = next.pieces.map((p) => p.words).join(" \u2026 ");

    setAnswer(next);

    if (done && done.produced === answer) {
      setDone({ ...done, produced: next });
    }
    if (ver && ver.produced === answer) {
      const newVer = { ...ver, produced: next };
      if (ver.base === answer) {
        newVer.base = next;
      }
      setVer(newVer);
    }
  };

  const applyPieces = (
    current: BestPart,
    nextPieces: BestPart["pieces"],
    opts: { pair: boolean; keepOut?: { start: number; end: number }[]; cleanStart?: number }
  ) => {
    const stBefore = useEditor.getState();
    const cuesBefore = stBefore.project ? stBefore.project.cues : [];

    const entry: { answer: BestPart; lines: L[] | null; cues: CaptionCue[] } = { answer: current, lines: null, cues: cuesBefore };
    editStack.current.push(entry);
    setCanUndoEdit(true);

    let fittedWords = words;
    if (opts.pair) {
      const pairs: [Span, Span][] = [];
      const len = Math.min(current.pieces.length, nextPieces.length);
      for (let i = 0; i < len; i++) {
        pairs.push([current.pieces[i], nextPieces[i]]);
      }
      
      const apply = <T extends { start: number; end: number; text: string; words?: Word[] }>(cues: T[]) =>
        pairs.reduce((c, [b, a]) => fitWords(c, b, a, opts.keepOut), cues);

      setLines((prev) => { entry.lines = prev; return apply(prev); });

      const st = useEditor.getState();
      if (st.project && apply(st.project.cues) !== st.project.cues) {
        st.beginTransaction();
        st.update((p) => {
          p.cues = apply(p.cues);
        });
        st.endTransaction();
      }
      
      fittedWords = pairs.reduce(
        (ws, [b, a]) => fitWords(ws, b, a, opts.keepOut),
        words
      );
    }

    const base = { ...current, pieces: nextPieces.map((p) => ({ ...p, end: p.end + 1 })) };
    
    const spans = nextPieces.map((p) => ({
      start: p.start,
      end: p.end,
      cuts: p.cuts,
    }));

    const produced = editedPick(base, spans, fittedWords, range);

    let finalProduced = produced;
    if (opts.cleanStart !== undefined) {
      if (entry.lines === null) {
        setLines((prev) => {
          entry.lines = entry.lines ?? prev;
          return prev;
        });
      }
      finalProduced = cleanChoice(produced, opts.cleanStart);
    }

    setAnswer(finalProduced);
    setSpans(null);
    resetOrder();
  };

  const undoEdit = () => {
    if (editStack.current.length === 0) return;
    const last = editStack.current.pop();
    if (!last) return;
    
    setCanUndoEdit(editStack.current.length > 0);

    setAnswer(last.answer);
    setSpans(null);
    
    const saved = last.lines;
    if (saved) setLines(() => saved);

    const st = useEditor.getState();
    if (st.project && last.cues !== st.project.cues) {
      st.beginTransaction();
      st.update((p) => {
        p.cues = last.cues;
      });
      st.endTransaction();
    }
  };

  return {
    levels,
    gaps,
    cleanFresh,
    canClean,
    secondsToSave,
    cleaned,
    clean,
    cleanChoice,
    undo,
    versions,
    chosen,
    choose,
    fixCaption,
    applyPieces,
    undoEdit,
    canUndoEdit,
  };
}
