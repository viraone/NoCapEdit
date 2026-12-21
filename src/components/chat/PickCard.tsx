"use client";

import { useState, useEffect, useRef, useMemo, Fragment, type ReactNode } from "react";
import { BestPart } from "@/lib/chat/chatBridge";
import { clock, goalLine, checkGroups } from "@/lib/coach/pickCard";
import { PICK_RULE_NOTE } from "@/lib/coach/auditRule";
import { currentBanner } from "@/lib/coach/banner";
import { useEditor } from "@/store/editorStore";
import { playParts } from "@/lib/coach/playParts";
import { lengthOf, partsOf } from "@/lib/coach/spanParts";
import { PLAYER } from "@/lib/coach/previewPlayer";
import { SectionWindow } from "@/components/chat/section/SectionWindow";
import { StoryPlanBox } from "@/components/chat/StoryPlanBox";
import { storyPlan } from "@/lib/coach/storyPlan";
import { type Word, type Span } from "@/lib/coach/editPiece";
import { type Section } from "@/lib/coach/reference";
import type { Scene } from "@/lib/coach/watchVideo";
import { hookIndex, playOrder, viewPieces } from "@/lib/coach/hookView";
import { pieceNames } from "@/lib/coach/pieceNames";
import { missingNotes } from "@/lib/coach/missingNotes";
import { missingAfter } from "@/lib/coach/missingTexts";
import { sectionChoices, applyChoiceEdits, type Choice } from "@/lib/coach/sectionChoices";
import { textOf } from "@/lib/coach/editPiece";
import { useReelChoices } from "@/components/chat/useReelChoices";
import { usePlaybook } from "@/lib/coach/playbook";
import { type Swap } from "@/lib/coach/captionFix";
import { brokenRules, type RuleId } from "@/lib/coach/ruleCheck";
import { noneNote } from "@/lib/coach/noneNote";
import { PickPieceBlock } from "@/components/chat/PickPieceBlock";
import { CoachPartPopup } from "@/components/chat/CoachPartPopup";
import { useTimelinePick } from "@/lib/coach/timelinePickStore";
import { PART_COLORS, missingPartLabel } from "@/lib/coach/timelineBands";
import { popupHeaderFacts, warningTagLabels } from "@/lib/coach/popupLayout";
import type { PickViewMode } from "@/lib/coach/pickView";

export function LengthNumbers({
  from,
  to,
  min,
  max,
}: {
  from: number;
  to?: number;
  min: number;
  max: number;
}) {
  const goal = to !== undefined ? goalLine(to, min, max) : null;

  return (
    <div className="flex flex-wrap items-baseline gap-2">
      <span className={`text-xl ${to !== undefined ? "line-through" : ""}`}>
        {clock(from)}
      </span>
      <span className="text-coach-mute">→</span>
      {to !== undefined ? (
        <>
          <span className="text-3xl font-medium">{Math.round(to)} s</span>
          {goal && (
            <span className={goal.ok ? "text-[#5fe0a8]" : "text-coach-warn"}>
              {goal.text}
            </span>
          )}
        </>
      ) : (
        <span className="text-2xl font-medium">{min} to {max} s</span>
      )}
    </div>
  );
}

export function PickCard({
  pick,
  original,
  words,
  frames,
  videoSeconds,
  min,
  max,
  videoChanged,
  onChangeSpans,
  reference,
  hearing,
  onToggleOk,
  scenes,
  hookFirst,
  onHookFirst,
  onUseChoice,
  reel,
  tools,
  onFixCaption,
  opening,
  afterStory,
  rules,
  missing,
  viewMode = "panel",
}: {
  pick: BestPart;
  original: BestPart;
  words: Word[];
  frames: Record<number, string>;
  videoSeconds: number;
  min: number;
  max: number;
  videoChanged: boolean;
  onChangeSpans: (spans: Span[]) => void;
  reference?: (Section | undefined)[];
  hearing?: boolean;
  onToggleOk?: (i: number) => void;
  scenes?: Scene[];
  hookFirst?: boolean;
  onHookFirst?: (on: boolean) => void;
  onUseChoice?: (index: number, choice: Choice, isOpening: boolean) => void;
  reel?: ReturnType<typeof useReelChoices>;
  tools?: ReactNode;
  onFixCaption?: (index: number, swaps: Swap[]) => void;
  opening?: { index: number; node: ReactNode };
  afterStory?: ReactNode;
  rules?: { off: RuleId[]; allow: (ids: RuleId[]) => void; future: (ids: RuleId[]) => void };
  missing?: { part: "Why" | "Proof" | "Ending"; node: ReactNode }[];
  viewMode?: PickViewMode;
}) {
  const totalSec = pick.pieces.reduce((sum, p) => sum + lengthOf(p), 0);
  const hookAt = hookIndex(pick.pieces);
  const hookOn = hookAt >= 1 && (hookFirst ?? true);
  const order = playOrder(pick.pieces, hookOn);
  const names = pieceNames(pick.pieces, order);
  const notes = missingNotes(original.missing, pick.pieces, order.map((i) => names[i]), max);
  const groups = checkGroups(pick.checks, max, pick.pieces[order[0]]?.words);
  const project = useEditor((s) => s.project);
  const extraBanned = usePlaybook().values.extraBanned;
  const hasTitle = project ? (currentBanner(project)?.text ?? pick.screenWords) !== pick.screenWords : false;

  const [playingIdx, setPlayingIdx] = useState<number | null>(null);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [doneIdxs, setDoneIdxs] = useState<Set<number>>(new Set());
  const [playingChoice, setPlayingChoice] = useState<string | null>(null);
  const [editingChoice, setEditingChoice] = useState<{ index: number; key: string; start: number; end: number; cuts?: Span["cuts"] } | null>(null);
  const [boxFor, setBoxFor] = useState<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const openPieceIndex = useTimelinePick((s) => s.openPieceIndex);
  const openMissingPart = useTimelinePick((s) => s.openMissingPart);
  const closePopup = useTimelinePick((s) => s.closePopup);

  const story = useMemo(() => storyPlan(viewPieces(pick.pieces, hookOn), scenes), [pick.pieces, scenes, hookOn]);

  const shownNames = order.map((i) => names[i]);
  const missingAt = (pos: number) => (missing ?? []).filter((m) => missingAfter(m.part, shownNames) === pos);

  useEffect(() => {
    return () => {
      if (stopRef.current) {
        stopRef.current();
        stopRef.current = null;
      }
    };
  }, []);

  function stopPlay() {
    if (stopRef.current) {
      stopRef.current();
      stopRef.current = null;
    }
    setPlayingIdx(null);
    setPlayingChoice(null);
  }

  function handlePlayClick(i: number) {
    if (videoChanged) return;
    if (playingIdx === i) {
      stopPlay();
      return;
    }
    stopPlay();
    const piece = pick.pieces[i];
    const stop = playParts(PLAYER, partsOf(piece), () => {
      setPlayingIdx(null);
      stopRef.current = null;
    });
    stopRef.current = stop;
    setPlayingIdx(i);
  }

  function handlePlayChoice(key: string, choice: Choice) {
    if (videoChanged) return;
    if (playingChoice === key) {
      stopPlay();
      return;
    }
    stopPlay();
    stopRef.current = playParts(PLAYER, partsOf(choice), () => {
      setPlayingChoice(null);
      stopRef.current = null;
    });
    setPlayingChoice(key);
  }

  function openEditor(i: number) {
    if (videoChanged) return;
    stopPlay();
    setEditingIdx(i);
  }

  /** The rules a part breaks: one place, so the panel, the pop-up header and its card say the same. */
  function brokenFor(i: number) {
    const piece = pick.pieces[i];
    const judged = original.partLines?.[names[i] as "Opening" | "How it works" | "Proof" | "Ending"];
    return rules
      ? brokenRules({ words: piece.words || "", seconds: lengthOf(piece), start: piece.start, end: piece.end, label: (names[i] === "Opening" || names[i] === "How it works" || names[i] === "Proof" || names[i] === "Ending") ? names[i] : piece.label }, rules.off, judged)
      : [];
  }

  function renderPiece(i: number, pos: number, inPopup = false) {
    const piece = pick.pieces[i];
    const color = PART_COLORS[pos % PART_COLORS.length];
    const frame = frames[piece.start];
    const movedFirst = hookOn && pos === 0;
    const isPlaying = playingIdx === i;
    const canPlay = !videoChanged;
    const judged = original.partLines?.[names[i] as "Opening" | "How it works" | "Proof" | "Ending"];
    const choices = onUseChoice ? applyChoiceEdits(sectionChoices(words, names[i], pick.pieces, 2, extraBanned, judged), reel?.edits ?? {}, words) : [];
    const broken = brokenFor(i);

    return (
      <PickPieceBlock
        pos={pos}
        piece={piece}
        name={names[i]}
        color={color}
        frame={frame}
        movedFirst={movedFirst}
        isPlaying={isPlaying}
        canPlay={canPlay}
        videoChanged={videoChanged}
        broken={broken}
        reference={reference?.[i]}
        hearing={hearing}
        isOpening={opening?.index === i}
        openingNode={opening?.node}
        done={doneIdxs.has(i)}
        boxOpen={boxFor === i}
        onSetBoxOpen={(open) => setBoxFor(open ? i : null)}
        onPlay={() => handlePlayClick(i)}
        onEdit={() => openEditor(i)}
        onToggleOk={onToggleOk ? () => onToggleOk?.(i) : undefined}
        onAllowRules={rules ? (ids) => rules!.allow(ids) : undefined}
        onFutureRules={rules ? (ids) => rules!.future(ids) : undefined}
        onFixCaption={onFixCaption ? (swaps) => onFixCaption?.(i, swaps) : undefined}
        choices={choices}
        noChoiceNote={noneNote(names[i], i, judged, pick.pieces, names)}
        playingChoiceIdx={playingChoice?.startsWith(`${i}:`) ? Number(playingChoice.split(":")[1]) : null}
        onPlayChoice={(c) => handlePlayChoice(`${i}:${c}`, choices[c])}
        onUseChoice={onUseChoice ? (c) => {
          stopPlay();
          onUseChoice?.(i, choices[c], pos === 0);
          if (reel && reel.added.some(a => a.key === choices[c].key)) {
            reel.remove(choices[c].key);
          }
        } : undefined}
        onEditChoice={(c) => {
          if (videoChanged) return;
          stopPlay();
          const ch = choices[c];
          if (ch) {
            setEditingChoice({ index: i, key: ch.key, start: ch.start, end: ch.end, cuts: ch.cuts });
          }
        }}
        judged={judged}
        addedChoices={reel ? choices.map(c => reel.added.some(a => a.key === c.key)) : undefined}
        onToggleChoice={reel ? (c: number) => reel.toggle(choices[c].key, i, choices[c]) : undefined}
        inPopup={inPopup}
      />
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <LengthNumbers from={videoSeconds} to={totalSec} min={min} max={max} />

      {hookAt >= 1 && onHookFirst && (
        <div data-testid="coach-hook-switch" className="flex items-center gap-2 text-[14px]">
          <span className="text-coach-mute">Opening line:</span>
          <button
            type="button"
            aria-pressed={hookOn}
            data-testid="coach-hook-first"
            onClick={() => onHookFirst(true)}
            disabled={videoChanged}
            className={hookOn ? "rounded-lg bg-sys-blue px-3.5 py-2.5 text-white" : "rounded-lg border border-white/25 px-3.5 py-2.5 text-coach-mute hover:text-white"}
          >
            Opening first
          </button>
          <button
            type="button"
            aria-pressed={!hookOn}
            data-testid="coach-time-order"
            onClick={() => onHookFirst(false)}
            disabled={videoChanged}
            className={!hookOn ? "rounded-lg bg-sys-blue px-3.5 py-2.5 text-white" : "rounded-lg border border-white/25 px-3.5 py-2.5 text-coach-mute hover:text-white"}
          >
            Time order
          </button>
          {hookOn && (
            <div data-testid="coach-hook-note" className="text-[13px] text-coach-mute">
              The opening line is moved to the front. The other pieces stay in the order they were said.
            </div>
          )}
        </div>
      )}

      {tools ? (
        tools
      ) : (
        <div className="flex gap-[3px] h-[10px]">
          {order.map((i, pos) => {
            const p = pick.pieces[i];
            return (
              <div
                key={i}
                className="rounded"
                style={{
                  flexGrow: lengthOf(p),
                  backgroundColor: PART_COLORS[pos % PART_COLORS.length],
                }}
              />
            );
          })}
        </div>
      )}

      {pick.screenWords && pick.screenWords.trim() !== "" && (
        <div data-testid="coach-screen-words" className="rounded-[10px] bg-black/25 p-2.5">
          {hasTitle ? (
            <div className="text-[13px] text-coach-mute">Your title stays.</div>
          ) : (
            <>
              <div className="text-[15px] text-coach-mute">Words on screen</div>
              <div className="text-[15px]">&ldquo;{pick.screenWords}&rdquo;</div>
              <div className="text-[15px] text-coach-mute">shown for the first 5 seconds</div>
            </>
          )}
        </div>
      )}

      {story && <StoryPlanBox plan={story} pieceNames={order.map((i) => names[i])} />}

      {afterStory}

      {viewMode === "timeline" ? (
        <>
          <div data-testid="coach-timeline-hint" className="rounded-[10px] bg-black/25 px-3 py-2 text-[13px] text-coach-mute">
            Parts are shown as coloured bands on the timeline. Click any band to see its line, warnings, or other choices. Drag an edge to trim.
          </div>
          {(missing ?? []).map((m) => <div key={`missing-${m.part}`}>{m.node}</div>)}
        </>
      ) : (
        <>
          {missingAt(-1).map((m) => <div key={`missing-${m.part}`}>{m.node}</div>)}

          {order.map((i, pos) => (
            <Fragment key={i}>
              {renderPiece(i, pos, false)}
              {missingAt(pos).map((m) => <div key={`missing-${m.part}`}>{m.node}</div>)}
            </Fragment>
          ))}
        </>
      )}

      {notes.length > 0 && (
        <div data-testid="coach-missing-parts" className="mt-2 text-[13px] text-coach-mute">
          {notes.map((note) => (
            <div key={note}>{note}</div>
          ))}
        </div>
      )}

      {reference?.some((r) => r !== undefined) && (
        <div data-testid="coach-saved" className="text-[13px] text-coach-mute">
          Your sections are saved with this project.
        </div>
      )}

      {groups.toFix.length > 0 && (
        <div className="rounded-[10px] bg-[#2b2414] px-3 py-2.5">
          <div className="text-coach-warn font-medium">
            ⚠ {groups.toFix.length} thing{groups.toFix.length === 1 ? "" : "s"} to check
          </div>
          {groups.toFix.map((item, i) => (
            <div key={i} data-testid="coach-check" className="text-[#ffe2a8]">
              {item}
            </div>
          ))}
        </div>
      )}

      {groups.passed.length > 0 && (
        <div className="flex flex-wrap gap-x-1.5 text-[#5fe0a8]">
          <span>✓ </span>
          {groups.passed.map((label, i) => (
            <span key={i} data-testid="coach-check">
              {label}
              {i < groups.passed.length - 1 ? " · " : ""}
            </span>
          ))}
        </div>
      )}

      {groups.notChecked.filter((item) => !(story && item === "Pictures not checked")).map((item, i) => (
        <div key={i} data-testid="coach-check" className="text-coach-mute">
          {item}
        </div>
      ))}

      <details>
        <summary className="cursor-pointer text-[13px] text-coach-mute">Why these pieces?</summary>
        <div className="text-[13px] text-coach-mute">{pick.why}</div>
        <p data-testid="coach-pick-rule" className="text-[13px] text-coach-mute">
          {PICK_RULE_NOTE}
        </p>
      </details>

      {viewMode === "timeline" && !videoChanged && editingIdx === null && editingChoice === null && (() => {
        if (openPieceIndex !== null) {
          const pos = order.indexOf(openPieceIndex);
          if (pos >= 0) {
            return (
              <CoachPartPopup
                open
                title={names[openPieceIndex]}
                color={PART_COLORS[pos % PART_COLORS.length]}
                facts={popupHeaderFacts(pick.pieces[openPieceIndex]) + (hookOn && pos === 0 ? " \u00b7 moved first" : "")}
                warnings={warningTagLabels(brokenFor(openPieceIndex))}
                onClose={() => {
                  stopPlay();
                  closePopup();
                }}
              >
                {renderPiece(openPieceIndex, pos, true)}
              </CoachPartPopup>
            );
          }
        }
        if (openMissingPart !== null) {
          const m = (missing ?? []).find((item) => item.part === openMissingPart);
          if (m) {
            return (
              <CoachPartPopup
                open
                title={"Missing: " + missingPartLabel(m.part)}
                color="#f59e0b"
                onClose={() => {
                  stopPlay();
                  closePopup();
                }}
              >
                {m.node}
              </CoachPartPopup>
            );
          }
        }
        return null;
      })()}

      {editingIdx !== null && (
        <SectionWindow
          originals={original.pieces}
          pieces={pick.pieces}
          startIndex={editingIdx}
          words={words}
          videoSeconds={videoSeconds}
          min={min}
          max={max}
          names={names}
          onDone={(spans) => {
            onChangeSpans(spans);
            if (editingIdx !== null) {
              setDoneIdxs((prev) => {
                const next = new Set(prev);
                next.add(editingIdx);
                return next;
              });
            }
            setEditingIdx(null);
          }}
          onCancel={() => setEditingIdx(null)}
        />
      )}

      {editingChoice && (
        <SectionWindow
          originals={original.pieces.map((p, idx) =>
            idx === editingChoice.index
              ? { ...p, start: editingChoice.start, end: editingChoice.end, cuts: editingChoice.cuts, words: textOf(words, editingChoice) }
              : p
          )}
          pieces={pick.pieces.map((p, idx) =>
            idx === editingChoice.index
              ? { ...p, start: editingChoice.start, end: editingChoice.end, cuts: editingChoice.cuts, words: textOf(words, editingChoice) }
              : p
          )}
          startIndex={editingChoice.index}
          words={words}
          videoSeconds={videoSeconds}
          min={min}
          max={max}
          names={names}
          onDone={(spans) => {
            const idx = editingChoice.index;
            const currentPiece = pick.pieces[idx];
            reel?.setEdit(editingChoice.key, spans[idx]);

            const otherSpans = spans.map((s, i) => (i === idx ? currentPiece : s));
            const hasChange = otherSpans.some((s, i) => {
              if (i === idx) return false;
              const p = pick.pieces[i];
              return s.start !== p.start || s.end !== p.end || JSON.stringify(s.cuts) !== JSON.stringify(p.cuts);
            });

            if (hasChange) {
              onChangeSpans(otherSpans);
            }
            setEditingChoice(null);
          }}
          onCancel={() => setEditingChoice(null)}
        />
      )}
    </div>
  );
}
