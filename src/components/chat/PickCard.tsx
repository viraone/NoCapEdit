"use client";

import { useState, useEffect, useRef, useMemo, Fragment, type ReactNode } from "react";
import { BestPart } from "@/lib/chat/chatBridge";
import { clock, goalLine, pieceHeading, checkGroups } from "@/lib/coach/pickCard";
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
import { type Section, sameWords } from "@/lib/coach/reference";
import type { Scene } from "@/lib/coach/watchVideo";
import { hookIndex, playOrder, viewPieces } from "@/lib/coach/hookView";
import { pieceNames } from "@/lib/coach/pieceNames";
import { missingNotes } from "@/lib/coach/missingNotes";
import { missingAfter } from "@/lib/coach/missingTexts";
import { sectionChoices, applyChoiceEdits, type Choice } from "@/lib/coach/sectionChoices";
import { OtherChoices } from "@/components/chat/OtherChoices";
import { textOf } from "@/lib/coach/editPiece";
import { useReelChoices } from "@/components/chat/useReelChoices";
import { usePlaybook } from "@/lib/coach/playbook";
import { wordSwaps, type Swap } from "@/lib/coach/captionFix";
import { RuleWarning, RuleBox } from "./RuleWarning";
import { brokenRules, type RuleId } from "@/lib/coach/ruleCheck";
import { noneNote } from "@/lib/coach/noneNote";

const COLORS = ["#8fb8ff", "#5fe0a8", "#c99bff", "#ffc14d"];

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
                  backgroundColor: COLORS[pos % COLORS.length],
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

      {missingAt(-1).map((m) => <div key={`missing-${m.part}`}>{m.node}</div>)}

      {order.map((i, pos) => {
        const piece = pick.pieces[i];
        const color = COLORS[pos % COLORS.length];
        const frame = frames[piece.start];
        const rawWords = piece.words || "";
        const heading = pieceHeading(pos, { ...piece, label: names[i] });
        const movedFirst = hookOn && pos === 0;
        const isPlaying = playingIdx === i;
        const canPlay = !videoChanged;
        const label = piece.label ? ` · ${piece.label}` : "";
        const judged = original.partLines?.[names[i] as "Opening" | "How it works" | "Proof" | "Ending"];
        const choices = onUseChoice ? applyChoiceEdits(sectionChoices(words, names[i], pick.pieces, 2, extraBanned, judged), reel?.edits ?? {}, words) : [];
        const broken = rules
          ? brokenRules({ words: rawWords, seconds: lengthOf(piece), start: piece.start, end: piece.end, label: (names[i] === "Opening" || names[i] === "How it works" || names[i] === "Proof" || names[i] === "Ending") ? names[i] : piece.label }, rules.off, judged)
          : [];

        return (
          <Fragment key={i}>
          <div
            data-testid="coach-piece"
            className={`rounded-[10px] bg-black/25 p-2.5 flex gap-3 w-full text-left cursor-pointer hover:bg-black/35 ${isPlaying ? "bg-black/45" : ""}`}
            style={{ borderLeft: `3px solid ${color}` }}
            onClick={() => openEditor(i)}
          >
            {frame ? (
              <img
                src={frame}
                alt=""
                className="w-[46px] h-[74px] object-cover rounded"
              />
            ) : (
              <div className="w-[46px] h-[74px] rounded bg-coach-raise" />
            )}
            <div className="flex flex-col flex-1">
              <div className="flex justify-between items-center">
                <div className="text-[15px]" style={{ color }}>
                  {heading}{movedFirst ? " · moved first" : ""}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="coach-piece-play"
                    title="Hear this part"
                    disabled={!canPlay}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayClick(i);
                    }}
                    className="rounded-lg px-3.5 py-2.5 text-[16px] text-coach-mute hover:text-white"
                  >
                    {isPlaying ? "■ Stop" : "▶ Play"}
                  </button>
                  <button
                    type="button"
                    data-testid="coach-piece-edit"
                    title="Change where this part starts and ends"
                    disabled={!canPlay}
                    onClick={(e) => {
                      e.stopPropagation();
                      openEditor(i);
                    }}
                    className="rounded-lg px-3.5 py-2.5 text-[16px] text-coach-mute hover:text-white"
                  >
                    Edit
                  </button>
                </div>
              </div>
              {(() => {
                const name = names[i];
                let role = "";
                if (name === "Opening") {
                  role = "The first thing viewers hear. It decides if they keep watching.";
                } else if (name === "How it works") {
                  role = "Shows what the product does.";
                } else if (name === "Worry") {
                  role = "An honest downside, or a doubt viewers may have.";
                } else if (name === "Proof") {
                  role = "Why viewers should believe it.";
                } else if (name === "Ending") {
                  role = "The last thing they hear.";
                }
                if (!role) return null;
                return (
                  <>
                    <div data-testid="coach-piece-role" className="text-[15px] text-coach-mute">
                      {role}
                    </div>
                    {piece.closest && (
                      <div data-testid="coach-closest-only" className="text-[13px] text-coach-mute">
                        Closest only: it {piece.closest}.
                      </div>
                    )}
                  </>
                );
              })()}
              <RuleWarning broken={broken} />
              <div className="text-[15px]">
                &ldquo;{rawWords}&rdquo;
              </div>
              {reference?.[i] && (
                <>
                  {opening?.index !== i && (
                    <div data-testid="coach-heard" className="text-[15px] text-coach-mute">
                      {reference[i]!.heard === null
                        ? hearing
                          ? "Listening…"
                          : "Not listened to yet"
                        : sameWords(rawWords, reference[i]!.heard!)
                          ? "Heard: the same words"
                          : (
                            <span className="text-coach-warn">
                              Heard: &ldquo;{reference[i]!.heard || "nothing"}&rdquo;
                            </span>
                          )}
                    </div>
                  )}
                  <button
                    type="button"
                    data-testid="coach-sounds-good"
                    aria-pressed={reference[i]!.ok}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!reference[i]!.ok && broken.length > 0) {
                        setBoxFor(i);
                      } else {
                        onToggleOk?.(i);
                      }
                    }}
                    className={`rounded-lg px-3.5 py-2.5 text-[16px] mt-1 self-start ${
                      reference[i]!.ok ? "text-sys-green" : "text-coach-mute"
                    }`}
                  >
                    {reference[i]!.ok ? "✓ Liked" : "I like this line"}
                  </button>
                  {boxFor === i && broken.length > 0 && (
                    <RuleBox
                      broken={broken}
                      onProject={() => {
                        const ids = broken.map((b) => b.id);
                        rules!.allow(ids);
                        setBoxFor(null);
                      }}
                      onFuture={() => {
                        const ids = broken.map((b) => b.id);
                        rules!.future(ids);
                        setBoxFor(null);
                        onToggleOk?.(i);
                      }}
                      onCancel={() => setBoxFor(null)}
                    />
                  )}
                  {opening?.index === i && (
                    <div className="text-[15px] text-coach-mute">
                      Press it and the coach remembers this line for your next videos.
                    </div>
                  )}
                  {onFixCaption && !videoChanged && (() => {
                    const swaps = wordSwaps(rawWords, reference[i]!.heard);
                    if (swaps.length === 0) return null;
                    return (
                      <button
                        type="button"
                        data-testid="coach-fix-caption"
                        onClick={(e) => {
                          e.stopPropagation();
                          onFixCaption(i, swaps);
                        }}
                        className="self-start rounded-lg border border-white/25 px-3.5 py-2 text-[13px] text-white mt-1"
                      >
                        Fix caption: {swaps.map((s) => `${s.from} → ${s.to}`).join(", ")}
                      </button>
                    );
                  })()}
                </>
              )}
              {doneIdxs.has(i) && (
                <button
                  type="button"
                  data-testid="coach-piece-preview"
                  disabled={!canPlay}
                  onClick={(e) => {
                    e.stopPropagation();
                    handlePlayClick(i);
                  }}
                  className="self-end mt-1 rounded-lg border border-white/20 px-3.5 py-2.5 text-[14px] text-white hover:bg-white/10 disabled:opacity-40"
                >
                  {isPlaying ? "■ Stop" : "▶ Preview"}
                </button>
              )}
              {opening?.index === i && (
                <div className="w-full cursor-default" onClick={(e) => e.stopPropagation()}>
                  {opening.node}
                </div>
              )}
              {onUseChoice && choices.length === 0 && (
                <div data-testid="coach-no-choice" className="text-[13px] text-coach-mute">
                  {noneNote(names[i], i, judged, pick.pieces, names)}
                </div>
              )}
              <OtherChoices
                choices={choices}
                disabled={videoChanged}
                playing={playingChoice?.startsWith(`${i}:`) ? Number(playingChoice.split(":")[1]) : null}
                onPlay={(c) => handlePlayChoice(`${i}:${c}`, choices[c])}
                onUse={(c) => {
                  stopPlay();
                  onUseChoice?.(i, choices[c], pos === 0);
                  if (reel && reel.added.some(a => a.key === choices[c].key)) {
                    reel.remove(choices[c].key);
                  }
                }}
                onEdit={(c) => {
                  if (videoChanged) return;
                  stopPlay();
                  const ch = choices[c];
                  if (ch) {
                    setEditingChoice({ index: i, key: ch.key, start: ch.start, end: ch.end, cuts: ch.cuts });
                  }
                }}
                part={names[i]}
                judged={judged}
                {...(reel ? {
                  added: choices.map(c => reel.added.some(a => a.key === c.key)),
                  onToggle: (c: number) => reel.toggle(choices[c].key, i, choices[c]),
                } : {})}
              />
            </div>
          </div>
          {missingAt(pos).map((m) => <div key={`missing-${m.part}`}>{m.node}</div>)}
          </Fragment>
        );
      })}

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
