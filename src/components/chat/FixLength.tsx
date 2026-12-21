"use client";

import { rulesOffEverywhere } from "@/lib/coach/ruleAllow";
import { useState, useEffect, useMemo, useRef } from "react";
import { useCoach } from "@/lib/coach/coachStore";
import { lengthRange, type Scene } from "@/lib/coach/watchVideo";
import { listenVideo, clipsKey } from "@/lib/coach/listenVideo";
import { askBestPart, type BestPart, type DesktopChatBridge } from "@/lib/chat/chatBridge";
import { useEditor } from "@/store/editorStore";
import { useCoachPick } from "@/lib/coach/pickForChat";
import { activeMoment } from "@/components/timeline/useActiveMoment";
import { keepPieces } from "@/lib/coach/keepPieces";
import { grabFrames } from "@/lib/coach/grabFrames";
import { FixConfirm } from "@/components/chat/FixConfirm";
import { PickCard, LengthNumbers } from "@/components/chat/PickCard";
import { videoLength } from "@/lib/coach/projectInput";
import { currentBanner } from "@/lib/coach/banner";
import { allWords, textOf, type Word } from "@/lib/coach/editPiece";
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
import { keepInOrder } from "@/lib/coach/keepInOrder";
import { hookIndex, playOrder, splitHook } from "@/lib/coach/hookView";
import { playParts } from "@/lib/coach/playParts";
import { PLAYER } from "@/lib/coach/previewPlayer";
import { useReelChoices } from "@/components/chat/useReelChoices";
import { reelItems, reelPlan, reelSeconds } from "@/lib/coach/reelOrder";
import { pieceNames } from "@/lib/coach/pieceNames";
import { ReelOrderList } from "@/components/chat/ReelOrderList";
import { usePickTools } from "@/components/chat/usePickTools";
import { PickTools } from "@/components/chat/PickTools";
import { usePlaybook } from "@/lib/coach/playbook";
import { OpeningLab } from "@/components/chat/OpeningLab";
import OpeningRuleNote from "@/components/chat/OpeningRuleNote";
import { openingRule } from "@/lib/coach/openingRule";
import { lineAsOpening } from "@/lib/coach/lineAsOpening";
import MissingPartNote from "./MissingPartNote";
import { RulesOffList } from "./RuleWarning";
import { useRuleGuard } from "./useRuleGuard";
import { usePickFromChat } from "./usePickFromChat";
import { closestFor, addPart, type Part, type Closest } from "@/lib/coach/closestLine";
import { usePickView, effectivePickView, type PickViewMode } from "@/lib/coach/pickView";
import { PickViewSwitch, PickViewChoiceDialog } from "@/components/chat/PickViewSwitch";
import { buildTimelineBands, missingPartLabel, applyDragToPieces } from "@/lib/coach/timelineBands";
import { useTimelinePick } from "@/lib/coach/timelinePickStore";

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
  const askedPartLinesRef = useRef<string | null>(null);
  const viewMode = usePickView((s) => s.mode);
  const viewHydrated = usePickView((s) => s.hydrated);
  const setViewMode = usePickView((s) => s.setMode);
  const [askView, setAskView] = useState(false);
  const effectiveView = effectivePickView(viewMode);

  const kind = useCoach((s) => s.watched?.kind);
  const about = useCoach((s) => s.watched?.about) ?? "";
  const { min, max } = lengthRange(kind);
  const assetUrls = useEditor((s) => s.assetUrls);
  const project = useEditor((s) => s.project);
  const currentSeconds = project ? videoLength(project) : 0;

  const reel = useReelChoices(project?.id ?? "", snapshot ?? "");
  const { values } = usePlaybook();
  const extraBanned = values.extraBanned;
  const guard = useRuleGuard(project?.id);

  const watched = useCoach((s) => s.watched);
  const watchedClips = useCoach((s) => s.watchedClips);
  const scenes = useMemo<Scene[] | undefined>(() => {
    if (!watched || watched.kind !== "review") return undefined;
    if (!project || watchedClips !== clipsKey(project)) return undefined;
    const s = watched.scenes?.slice(0, 40);
    return s && s.length > 0 ? s : undefined;
  }, [watched, watchedClips, project]);

  const words = useMemo(() => allWords(lines), [lines]);
  const shown = useMemo(() => {
    if (!answer) return null;
    return spans ? editedPick(answer, spans, words, { min, max }) : answer;
  }, [answer, spans, words, min, max]);

  useEffect(() => {
    if (!project) return;
    useCoachPick.getState().set(project.id, shown);
  }, [project, shown]);

  useEffect(() => {
    if (!viewHydrated) usePickView.getState().init();
  }, [viewHydrated]);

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

  const openingIndex = final ? playOrder(final.pieces, hookFirst)[0] : 0;

  const rule = useMemo(() => openingRule(fixedLines), [fixedLines]);
  const videoChanged = project ? clipsKey(project) !== snapshot : false;

  const missingItems = useMemo(() => {
    if (!final) return [];
    const items: { part: Part; closest: Closest }[] = [];
    for (const part of ["Why", "Proof", "Ending"] as Part[]) {
      const entry = (final.missing ?? []).find((m) => m.name === part);
      if (!entry) continue;
      const hasPiece = final.pieces.some((p) => {
        if (part === "Proof") {
          return p.label === "Proof";
        }
        return p.label === part;
      });
      if (hasPiece) continue;
      const closest = closestFor(part, fixedLines, final.pieces, (entry as { closest?: Closest }).closest);
      if (!closest) continue;
      items.push({ part, closest });
    }
    return items;
  }, [final, fixedLines]);

  const tools = usePickTools({
    answer,
    spans,
    shown: final,
    setAnswer,
    setSpans,
    setLines,
    words: allWords(fixedLines),
    range: { min, max },
    videoSeconds: currentSeconds,
    extraBanned,
    hookFirst,
    resetOrder: () => reel.setOrder(null),
  });

  const toolsRef = useRef(tools);
  useEffect(() => {
    toolsRef.current = tools;
  });

  useEffect(() => {
    if (!project || !final || !snapshot || videoChanged || effectiveView !== "timeline") {
      useTimelinePick.getState().clear(project?.id);
      return;
    }
    const bands = buildTimelineBands(final.pieces, hookFirst);
    const missing = missingItems.map((m) => ({ part: m.part, label: missingPartLabel(m.part) }));
    const pieceSpans = final.pieces.map((p) => ({ start: p.start, end: p.end, cuts: p.cuts }));
    useTimelinePick.getState().setSession({
      projectId: project.id,
      snapshot,
      bands,
      spans: pieceSpans,
      missing,
      videoSeconds,
      gaps: tools.gaps,
      onDragSpans: (next, index) => {
        const nextPieces = applyDragToPieces(final.pieces, next);
        toolsRef.current.applyPieces(final, nextPieces, {
          pair: false,
          cleanStart: nextPieces[index]?.start,
        });
      },
      canUndo: tools.canUndoEdit,
      onUndo: () => toolsRef.current.undoEdit(),
    });
  }, [project, final, snapshot, videoChanged, effectiveView, hookFirst, missingItems, videoSeconds, tools.gaps, tools.canUndoEdit]);

  useEffect(() => {
    return () => {
      useTimelinePick.getState().clear();
    };
  }, []);

  usePickFromChat({
    projectId: project?.id,
    lines,
    pick: final,
    openingIndex,
    videoChanged: project ? clipsKey(project) !== snapshot : false,
    applyPieces: tools.applyPieces,
  });

  function onPressPick() {
    const saved = usePickView.getState().mode;
    if (saved === null) {
      setAskView(true);
      return;
    }
    void onPick();
  }

  function onChooseView(mode: PickViewMode) {
    setViewMode(mode);
    setAskView(false);
    void onPick();
  }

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
        rulesOff: guard.everywhere,
      });
      if (!res.ok) {
        setError(res.why);
        return;
      }
      const live = useEditor.getState().project;
      setVideoSeconds(live ? videoLength(live) : 0);
      setLines(l);
      setAnswer(tools.cleanFresh(res.reply));
      setSpans(null);
      reel.clear();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPicking(false);
    }
  }

  const wanted = useMemo(() => {
    if (!final) return [];
    return final.pieces.flatMap(partsOf);
  }, [final]);

  const hookOn = !!final && hookFirst && hookIndex(final.pieces) >= 1;

  const names = useMemo(() => {
    if (!shown) return [];
    return pieceNames(shown.pieces, playOrder(shown.pieces, hookOn));
  }, [shown, hookOn]);

  const extras = useMemo(() => {
    return reel.added.map((a) => {
      const e = reel.edits[a.key];
      const s = e ?? a.choice;
      return {
        key: a.key,
        after: a.after,
        start: s.start,
        end: s.end,
        cuts: s.cuts,
        words: e ? textOf(words, e) : a.choice.words,
      };
    });
  }, [reel.added, reel.edits, words]);

  const items = useMemo(() => {
    if (!shown) return [];
    const sections = shown.pieces.map((p) => ({
      start: p.start,
      end: p.end,
      cuts: p.cuts,
      words: p.words ?? "",
    }));
    return reelItems(sections, names, playOrder(shown.pieces, hookOn), extras, reel.order);
  }, [shown, names, hookOn, extras, reel.order]);

  const custom = reel.order !== null || items.some((i) => i.added);
  const plan = custom ? reelPlan(items) : null;

  // The effect below works from this string: `wanted` can be a new array on every draw.
  const wantedParts = plan ? JSON.stringify(plan.parts) : (wanted.length === 0 ? "" : JSON.stringify(wanted));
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
    if (!answer || answer.partLines !== undefined || lines.length === 0) return;
    
    const pickKey = JSON.stringify(answer.pieces);
    if (askedPartLinesRef.current === pickKey) return;
    askedPartLinesRef.current = pickKey;

    const bridge = window.nocapDesktop?.caption as unknown as DesktopChatBridge | undefined;
    if (!bridge || typeof bridge.partLines !== "function") return;

    const ask = {
      lines: lines.map((l) => ({ start: l.start, end: l.end, text: l.text })),
      off: rulesOffEverywhere(),
    };

    bridge.partLines(ask).then((res) => {
      if (res.ok) {
        setAnswer((current) => {
          if (!current) return current;
          if (JSON.stringify(current.pieces) !== pickKey) return current;
          return { ...current, partLines: res.reply };
        });
      }
    }).catch(() => {});
  }, [answer, lines]);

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
    const screenWords = final!.screenWords;
    const shouldAddWords = screenWords && screenWords.trim() !== "" && currentBanner(s.project) === null;
    const wordsArg = shouldAddWords ? screenWords : undefined;
    if (plan) {
      const sequence = plan.sequence.map((idx) => {
        const target = plan.parts[idx];
        let bestIdx = -1;
        let bestOverlap = 0;
        for (let j = 0; j < joins!.parts.length; j++) {
          const jp = joins!.parts[j];
          const s = Math.max(target.start, jp.start);
          const e = Math.min(target.end, jp.end);
          const overlap = Math.max(0, e - s);
          if (overlap > bestOverlap) {
            bestOverlap = overlap;
            bestIdx = j;
          }
        }
        return bestIdx;
      }).filter((idx) => idx >= 0);
      const seen = new Set<number>();
      const deduped = sequence.filter((idx) => {
        if (seen.has(idx)) return false;
        seen.add(idx);
        return true;
      });
      s.update((draft) => {
        draft.cues = shown!.pieces.reduce((cs, p, i) => keepHeardWords(cs, p, reference[i]?.heard), draft.cues);
        ok = keepInOrder(draft, joins!.parts, deduped, wordsArg);
      });
    } else {
      const at = hookOn ? hookIndex(final!.pieces) : -1;
      const hookParts = at >= 1 ? partsOf(final!.pieces[at]) : [];
      const hook = hookParts.length === 1 ? hookParts[0] : null;
      const rest = hook ? splitHook(joins!.parts, hook) : [];
      s.update((draft) => {
        draft.cues = shown!.pieces.reduce((cs, p, i) => keepHeardWords(cs, p, reference[i]?.heard), draft.cues);
        ok = hook && rest.length > 0 ? keepHookFirst(draft, hook, rest, wordsArg) : keepPieces(draft, joins!.parts, wordsArg);
      });
    }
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
          onClick={onPressPick}
          disabled={picking}
          className="rounded-lg bg-sys-blue px-3.5 py-2.5 text-[14px] font-medium text-white hover:bg-sys-blue/90 disabled:opacity-50"
        >
          {picking
            ? "Listening and picking. This can take a minute."
            : "Let the AI pick the best part"}
        </button>
        {viewMode !== null && (
          <div className="mt-2">
            <PickViewSwitch mode={viewMode} onChange={setViewMode} disabled={picking} />
          </div>
        )}
        <div className="mt-2 text-[13px] text-coach-mute">
          It keeps {min} to {max} seconds. You see it before anything is cut.
        </div>
        {error !== null && (
          <div className="mt-2 text-[13px] text-coach-bad">{error}</div>
        )}
        <PickViewChoiceDialog open={askView} onChoose={onChooseView} onCancel={() => setAskView(false)} />
      </div>
    );
  }

  return (
    <div data-testid="coach-best-part">
      <div className="mb-2">
        <PickViewSwitch mode={effectivePickView(viewMode)} onChange={setViewMode} />
      </div>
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
        onHookFirst={(on) => { setHookFirst(on); reel.setOrder(null); }}
        reel={reel}
        viewMode={effectiveView}
        onUseChoice={(index, choice, isOpening) => {
          if (!final) return;
          const pieces = swapPiece(final.pieces, index, choice, isOpening);
          // editedPick only recomputes words and checks for a piece whose edges differ, so give the new one a different end first
          const base = { ...final, pieces: pieces.map((p) => (p.start === choice.start ? { ...p, end: p.end + 1 } : p)) };
          const edited = editedPick(base, pieces.map((p) => ({ start: p.start, end: p.end, cuts: p.cuts })), allWords(fixedLines), { min, max });
          setAnswer(tools.cleanChoice(edited, choice.start));
          setSpans(null);
        }}
        tools={<PickTools tools={tools} pieces={final.pieces} hookFirst={hookFirst} videoSeconds={currentSeconds} disabled={project ? clipsKey(project) !== snapshot : false} onChangeSpans={(next) => setSpans(next)} hideMap={effectiveView === "timeline"} />}
        onFixCaption={tools.fixCaption}
        rules={{ off: guard.off, allow: guard.allow, future: guard.future }}
        opening={{
          index: openingIndex,
          node: (
            <div className={effectiveView === "timeline" ? "flex flex-col gap-6" : "contents"}>
              {!rule.met && !guard.off.includes("opening") && (
                <OpeningRuleNote
                  closest={rule.closest}
                  onPlay={(start, end) => {
                    if (videoChanged) return;
                    playParts(PLAYER, [{ start, end }], () => {});
                  }}
                  onUse={(line) => {
                    if (videoChanged || !final) return;
                    const next = lineAsOpening(final.pieces, openingIndex, line);
                    tools.applyPieces(final, next, { pair: false, cleanStart: line.start });
                  }}
                />
              )}
              <OpeningLab
                pick={final}
                index={openingIndex}
                words={allWords(fixedLines)}
                heard={reference?.[openingIndex]?.heard ?? undefined}
                hookFirst={hookFirst}
                levels={tools.levels}
                gaps={tools.gaps}
                banned={extraBanned}
                disabled={videoChanged}
                tools={tools}
                layout={effectiveView === "timeline" ? "popup" : "panel"}
              />
            </div>
          ),
        }}
        missing={missingItems.map((item) => ({
          part: item.part,
          node: (
            <MissingPartNote items={[item]} onPlay={(start, end) => { if (videoChanged) return; playParts(PLAYER, [{ start, end }], () => {}); }} onAdd={(part, line) => { if (videoChanged || !final) return; tools.applyPieces(final, addPart(final.pieces, line, part), { pair: false, cleanStart: line.start }); }} />
          ),
        }))}
        afterStory={final ? (
          <>
            <RulesOffList off={guard.everywhere} onTurnOn={guard.turnOn} />
          </>
        ) : null}
      />
      {project && clipsKey(project) === snapshot && (
        <ReelOrderList items={items} min={min} max={max} onOrder={reel.setOrder} onRemove={reel.remove} />
      )}
      <div className="mt-3 flex flex-wrap gap-2.5 items-start">
        <div className="flex-1">
          <FixConfirm
            summary={
              "Cut the video down to these pieces?" +
              (custom ? ` ${Math.round(reelSeconds(items))} s, ${items.length} pieces.` : "") +
              (hookOn && !custom ? " The hook line plays first." : "") +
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
              useTimelinePick.getState().clear(project?.id);
              setAnswer(null);
              setSpans(null);
              reel.clear();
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
            if (!cut && plan) { playParts(PLAYER, plan.sequence.map((i) => plan.parts[i]), () => {}); return; }
            if (!cut && hookOn) { playParts(PLAYER, playOrder(final.pieces, true).flatMap((i) => partsOf(final.pieces[i])), () => {}); return; }
            s.seek(cut ? 0 : final.pieces[0].start);
            engine.play();
          }}
          className="rounded-lg border border-white/25 bg-coach-raise px-3.5 py-2.5 text-[14px] font-medium text-white hover:bg-coach-raise/90"
        >
          Play from the start
        </button>
      </div>
    </div>
  );
}
