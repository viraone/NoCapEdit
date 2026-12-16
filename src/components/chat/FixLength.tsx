"use client";

import { useState, useEffect, useMemo } from "react";
import { useCoach } from "@/lib/coach/coachStore";
import { lengthRange, type Scene } from "@/lib/coach/watchVideo";
import { listenVideo, clipsKey } from "@/lib/coach/listenVideo";
import { askBestPart, type BestPart } from "@/lib/chat/chatBridge";
import { useEditor } from "@/store/editorStore";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { keepPieces } from "@/lib/coach/keepPieces";
import { grabFrames } from "@/lib/coach/grabFrames";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { PickCard, LengthNumbers } from "@/components/chat/PickCard";
import { videoLength } from "@/lib/coach/projectInput";
import { currentBanner } from "@/lib/coach/banner";
import { allWords, type Word } from "@/lib/coach/editPiece";
import { editedPick } from "@/lib/coach/editedPick";
import { swapPiece } from "@/lib/coach/sectionChoices";
import type { Span } from "@/lib/coach/editPiece";
import { loadPick, savePick, forgetPick } from "@/lib/coach/pickMemory";
import { loadReference, saveReference, approvedSamples } from "@/lib/coach/reference";
import { useReference } from "@/lib/coach/useReference";
import { keepHeardWords } from "@/lib/coach/heardWords";
import { partsOf } from "@/lib/coach/spanParts";
import { findFlashes } from "@/lib/coach/findFlashes";
import { engine } from "@/lib/playback/engine";
import { keepHookFirst } from "@/lib/coach/keepHookFirst";
import { hookIndex, playOrder, splitHook } from "@/lib/coach/hookView";
import { playParts } from "@/lib/coach/playParts";
import { PLAYER } from "@/lib/coach/previewPlayer";

export function FixLength() {
  const [restored] = useState(() => {
    const p = useEditor.getState().project;
    return p ? loadPick(p.id, clipsKey(p)) : null;
  });
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<BestPart | null>(restored?.answer ?? null);
  const [spans, setSpans] = useState<Span[] | null>(restored?.spans ?? null);
  const [lines, setLines] = useState<{ start: number; end: number; text: string; words?: Word[] }[]>(restored?.lines ?? []);
  const [snapshot, setSnapshot] = useState<string | null>(restored?.snapshot ?? null);
  const [videoSeconds, setVideoSeconds] = useState(restored?.videoSeconds ?? 0);
  const [frames, setFrames] = useState<Record<number, string>>({});
  const [joins, setJoins] = useState<{ key: string; parts: { start: number; end: number }[]; count: number } | null>(null);
  const [hookFirst, setHookFirst] = useState(true);

  const kind = useCoach((s) => s.watched?.kind);
  const about = useCoach((s) => s.watched?.about) ?? "";
  const { min, max } = lengthRange(kind);
  const assetUrls = useEditor((s) => s.assetUrls);
  const project = useEditor((s) => s.project);
  const currentSeconds = project ? videoLength(project) : 0;

  const watched = useCoach((s) => s.watched);
  const watchedClips = useCoach((s) => s.watchedClips);
  const scenes = useMemo<Scene[] | undefined>(() => {
    if (!watched || watched.kind !== "review") return undefined;
    if (!project || watchedClips !== clipsKey(project)) return undefined;
    const s = watched.scenes?.slice(0, 40);
    return s && s.length > 0 ? s : undefined;
  }, [watched, watchedClips, project]);

  async function onPick() {
    setError(null);
    setPicking(true);
    try {
      const s = useEditor.getState();
      if (!s.project) {
        setError("Open a project first.");
        return;
      }
      setSnapshot(clipsKey(s.project));
      const l = (
        await listenVideo(s.project, {
          signal: undefined,
          onProgress: () => {},
        })
      ).slice(0, 600);
      if (l.length === 0) {
        setError("I found no speech to go by, so trim this one by hand.");
        return;
      }
      const res = await askBestPart({
        lines: l,
        min,
        max,
        about: about.slice(0, 600),
        approved: approvedSamples(),
        scenes,
      });
      if (!res.ok) {
        setError(res.why);
        return;
      }
      const live = useEditor.getState().project;
      setVideoSeconds(live ? videoLength(live) : 0);
      setLines(l);
      setAnswer(res.reply);
      setSpans(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPicking(false);
    }
  }

  const words = useMemo(() => allWords(lines), [lines]);
  const shown = useMemo(() => {
    if (!answer) return null;
    return spans ? editedPick(answer, spans, words, { min, max }) : answer;
  }, [answer, spans, words, min, max]);

  const shownPieces = useMemo(() => {
    if (!shown) return null;
    return shown.pieces.map((p) => ({
      start: p.start,
      end: p.end,
      label: p.label ?? "",
      words: p.words ?? "",
    }));
  }, [shown]);

  const enabled = !!(shown && project && snapshot && clipsKey(project) === snapshot);
  const { rows: reference, hearing, toggleOk } = useReference(project, shownPieces, enabled);

  const fixedLines = useMemo(() => {
    if (!shown) return lines;
    return shown.pieces.reduce((ls, p, i) => keepHeardWords(ls, p, reference[i]?.heard), lines);
  }, [shown, reference, lines]);

  const final = useMemo(() => {
    if (!answer) return null;
    return spans ? editedPick(answer, spans, allWords(fixedLines), { min, max }, shown?.pieces.map((_, i) => reference[i]?.ok === true)) : answer;
  }, [answer, spans, fixedLines, min, max, shown, reference]);

  const wanted = useMemo(() => {
    if (!final) return [];
    return final.pieces.flatMap(partsOf);
  }, [final]);

  const hookOn = !!final && hookFirst && hookIndex(final.pieces) >= 1;

  // The effect below works from this string: `wanted` can be a new array on every draw.
  const wantedParts = wanted.length === 0 ? "" : JSON.stringify(wanted);
  const wantedKey = wantedParts === "" ? "" : wantedParts + "|" + (snapshot ?? "");

  useEffect(() => {
    if (wantedParts === "") return;
    const s = useEditor.getState();
    const proj = s.project;
    const urls = s.assetUrls;
    if (!proj) return;
    if (clipsKey(proj) !== snapshot) return;
    const controller = new AbortController();
    findFlashes(proj, urls, JSON.parse(wantedParts) as { start: number; end: number }[], controller.signal).then((res) => {
      if (!controller.signal.aborted) {
        setJoins({ key: wantedKey, parts: res.parts, count: res.count });
      }
    }).catch(() => {
      if (!controller.signal.aborted) {
        setJoins({ key: wantedKey, parts: JSON.parse(wantedParts) as { start: number; end: number }[], count: 0 });
      }
    });
    return () => controller.abort();
  }, [wantedKey, wantedParts, snapshot]);

  const ready = joins?.key === wantedKey;

  useEffect(() => {
    if (!answer || !project) return;
    savePick(project.id, { snapshot: snapshot ?? "", answer, spans, lines, videoSeconds });
  }, [answer, spans, lines, videoSeconds, snapshot, project]);

  useEffect(() => {
    if (!shown) return;
    const s = useEditor.getState();
    if (!s.project) return;
    const times = shown.pieces.map((p) => p.start + 0.3);
    grabFrames(s.project, assetUrls, times, undefined, 160)
      .then((stills) => {
        const map: Record<number, string> = {};
        stills.forEach((st, i) => {
          if (st.jpeg) map[shown.pieces[i].start] = st.jpeg;
        });
        setFrames(map);
      })
      .catch(() => {});
  }, [shown, assetUrls]);

  function onYes(): string | null {
    const s = useEditor.getState();
    if (activeMoment() !== null) return "Close the open moment first.";
    if (!s.project) return "Open a project first.";
    if (clipsKey(s.project) !== snapshot)
      return "The video changed. Press No, then pick again.";
    if (!ready) return "Still checking the joins. Press again in a moment.";
    let ok = false;
    const at = hookOn ? hookIndex(final!.pieces) : -1;
    const hookParts = at >= 1 ? partsOf(final!.pieces[at]) : [];
    const hook = hookParts.length === 1 ? hookParts[0] : null;
    const rest = hook ? splitHook(joins!.parts, hook) : [];
    s.update((draft) => {
      draft.cues = shown!.pieces.reduce((cs, p, i) => keepHeardWords(cs, p, reference[i]?.heard), draft.cues);
      const words = final!.screenWords;
      const shouldAddWords = words && words.trim() !== "" && currentBanner(draft) === null;
      ok = hook && rest.length > 0 ? keepHookFirst(draft, hook, rest, shouldAddWords ? words : undefined) : keepPieces(draft, joins!.parts, shouldAddWords ? words : undefined);
    });
    if (ok) s.seek(0);
    return ok ? null : "That part could not be cut.";
  }

  if (!answer || !shown || !final) {
    return (
      <div>
        {currentSeconds > max && (
          <div className="mb-2">
            <LengthNumbers from={currentSeconds} min={min} max={max} />
          </div>
        )}
        <button
          type="button"
          data-testid="coach-pick-part"
          onClick={onPick}
          disabled={picking}
          className="rounded bg-sys-blue px-3 py-1.5 text-[14px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-50"
        >
          {picking
            ? "Listening and picking. This can take a minute."
            : "Let the AI pick the best part"}
        </button>
        <div className="mt-2 text-[13px] text-coach-mute">
          It keeps {min} to {max} seconds. You see it before anything is cut.
        </div>
        {error !== null && (
          <div className="mt-2 text-[13px] text-coach-bad">{error}</div>
        )}
      </div>
    );
  }

  return (
    <div data-testid="coach-best-part">
      <PickCard
        pick={final}
        original={answer}
        words={allWords(fixedLines)}
        frames={frames}
        videoSeconds={videoSeconds}
        min={min}
        max={max}
        videoChanged={project ? clipsKey(project) !== snapshot : false}
        onChangeSpans={(next) => setSpans(next)}
        reference={reference}
        hearing={hearing}
        onToggleOk={toggleOk}
        scenes={scenes}
        hookFirst={hookFirst}
        onHookFirst={setHookFirst}
        onUseChoice={(index, choice, isOpening) => {
          if (!final) return;
          const pieces = swapPiece(final.pieces, index, choice, isOpening);
          // editedPick only recomputes words and checks for a piece whose edges differ, so give the new one a different end first
          const base = { ...final, pieces: pieces.map((p) => (p.start === choice.start ? { ...p, end: p.end + 1 } : p)) };
          setAnswer(editedPick(base, pieces.map((p) => ({ start: p.start, end: p.end, cuts: p.cuts })), allWords(fixedLines), { min, max }));
          setSpans(null);
        }}
      />
      <div className="mt-3 flex flex-wrap gap-2.5 items-start">
        <div className="flex-1">
          <FixConfirm
            summary={
              "Cut the video down to these pieces?" +
              (hookOn ? " The hook line plays first." : "") +
              (!ready && project && clipsKey(project) === snapshot
                ? " Checking the joins..."
                : ready && joins && joins.count > 0
                  ? ` Also trims ${joins.count} split-second picture flash${joins.count !== 1 ? "es" : ""} at the joins.`
                  : "")
            }
            onYes={onYes}
            doneText="Done. Press Undo to take it back, then press Measure again."
            onCancel={() => {
              if (project) {
                forgetPick(project.id);
                saveReference(project.id, loadReference(project.id).filter((s) => s.ok));
              }
              setAnswer(null);
              setSpans(null);
            }}
            buttonLabel="Use these pieces"
            yesDisabled={!ready}
            undone={!!project && snapshot !== null && clipsKey(project) === snapshot}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            const s = useEditor.getState();
            const cut = s.project && snapshot !== null && clipsKey(s.project) !== snapshot;
            if (!cut && hookOn) { playParts(PLAYER, playOrder(final.pieces, true).flatMap((i) => partsOf(final.pieces[i])), () => {}); return; }
            s.seek(cut ? 0 : final.pieces[0].start);
            engine.play();
          }}
          className="rounded border border-white/25 bg-coach-raise px-3 py-1.5 text-[14px] font-medium text-white hover:bg-coach-raise/90"
        >
          Play from the start
        </button>
      </div>
    </div>
  );
}
