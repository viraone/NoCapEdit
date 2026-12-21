"use client";

import type { ReactNode } from "react";
import type { BestPart } from "@/lib/chat/chatBridge";
import { pieceHeading } from "@/lib/coach/pickCard";
import { type Section, sameWords } from "@/lib/coach/reference";
import type { Choice } from "@/lib/coach/sectionChoices";
import { OtherChoices } from "@/components/chat/OtherChoices";
import { wordSwaps, type Swap } from "@/lib/coach/captionFix";
import { RuleWarning, RuleBox } from "./RuleWarning";
import type { Broken, RuleId } from "@/lib/coach/ruleCheck";

export interface PickPieceBlockProps {
  pos: number;
  piece: BestPart["pieces"][number];
  name: string;
  color: string;
  frame?: string;
  movedFirst: boolean;
  isPlaying: boolean;
  canPlay: boolean;
  videoChanged: boolean;
  broken: Broken[];
  reference?: Section;
  hearing?: boolean;
  isOpening: boolean;
  openingNode?: ReactNode;
  done: boolean;
  boxOpen: boolean;
  onSetBoxOpen: (open: boolean) => void;
  onPlay: () => void;
  onEdit: () => void;
  onToggleOk?: () => void;
  onAllowRules?: (ids: RuleId[]) => void;
  onFutureRules?: (ids: RuleId[]) => void;
  onFixCaption?: (swaps: Swap[]) => void;
  choices: Choice[];
  noChoiceNote?: string;
  playingChoiceIdx: number | null;
  onPlayChoice: (c: number) => void;
  onUseChoice?: (c: number) => void;
  onEditChoice: (c: number) => void;
  judged?: { start: number; end: number }[];
  addedChoices?: boolean[];
  onToggleChoice?: (c: number) => void;
  inPopup?: boolean;
}

export function PickPieceBlock({
  pos,
  piece,
  name,
  color,
  frame,
  movedFirst,
  isPlaying,
  canPlay,
  videoChanged,
  broken,
  reference,
  hearing,
  isOpening,
  openingNode,
  done,
  boxOpen,
  onSetBoxOpen,
  onPlay,
  onEdit,
  onToggleOk,
  onAllowRules,
  onFutureRules,
  onFixCaption,
  choices,
  noChoiceNote,
  playingChoiceIdx,
  onPlayChoice,
  onUseChoice,
  onEditChoice,
  judged,
  addedChoices,
  onToggleChoice,
  inPopup,
}: PickPieceBlockProps) {
  const rawWords = piece.words || "";
  const heading = pieceHeading(pos, { ...piece, label: name });

  return (
    <div
      data-testid="coach-piece"
      className={`rounded-[10px] bg-black/25 p-2.5 flex gap-3 w-full text-left cursor-pointer hover:bg-black/35 ${isPlaying ? "bg-black/45" : ""}`}
      style={{ borderLeft: `3px solid ${color}` }}
      onClick={() => {
        if (!inPopup) {
          onEdit();
        }
      }}
    >
      {frame ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={frame}
            alt=""
            className="w-[46px] h-[74px] object-cover rounded"
          />
        </>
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
                onPlay();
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
                onEdit();
              }}
              className="rounded-lg px-3.5 py-2.5 text-[16px] text-coach-mute hover:text-white"
            >
              Edit
            </button>
          </div>
        </div>
        {(() => {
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
        {reference && (
          <>
            {!isOpening && (
              <div data-testid="coach-heard" className="text-[15px] text-coach-mute">
                {reference.heard === null
                  ? hearing
                    ? "Listening…"
                    : "Not listened to yet"
                  : sameWords(rawWords, reference.heard!)
                    ? "Heard: the same words"
                    : (
                      <span className="text-coach-warn">
                        Heard: &ldquo;{reference.heard || "nothing"}&rdquo;
                      </span>
                    )}
              </div>
            )}
            <button
              type="button"
              data-testid="coach-sounds-good"
              aria-pressed={reference.ok}
              onClick={(e) => {
                e.stopPropagation();
                if (!reference.ok && broken.length > 0) {
                  onSetBoxOpen(true);
                } else {
                  onToggleOk?.();
                }
              }}
              className={`rounded-lg px-3.5 py-2.5 text-[16px] mt-1 self-start ${
                reference.ok ? "text-sys-green" : "text-coach-mute"
              }`}
            >
              {reference.ok ? "✓ Liked" : "I like this line"}
            </button>
            {boxOpen && broken.length > 0 && (
              <RuleBox
                broken={broken}
                onProject={() => {
                  const ids = broken.map((b) => b.id);
                  onAllowRules?.(ids);
                  onSetBoxOpen(false);
                }}
                onFuture={() => {
                  const ids = broken.map((b) => b.id);
                  onFutureRules?.(ids);
                  onSetBoxOpen(false);
                  onToggleOk?.();
                }}
                onCancel={() => onSetBoxOpen(false)}
              />
            )}
            {isOpening && (
              <div className="text-[15px] text-coach-mute">
                Press it and the coach remembers this line for your next videos.
              </div>
            )}
            {onFixCaption && !videoChanged && (() => {
              const swaps = wordSwaps(rawWords, reference.heard);
              if (swaps.length === 0) return null;
              return (
                <button
                  type="button"
                  data-testid="coach-fix-caption"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFixCaption(swaps);
                  }}
                  className="self-start rounded-lg border border-white/25 px-3.5 py-2 text-[13px] text-white mt-1"
                >
                  Fix caption: {swaps.map((s) => `${s.from} → ${s.to}`).join(", ")}
                </button>
              );
            })()}
          </>
        )}
        {done && (
          <button
            type="button"
            data-testid="coach-piece-preview"
            disabled={!canPlay}
            onClick={(e) => {
              e.stopPropagation();
              onPlay();
            }}
            className="self-end mt-1 rounded-lg border border-white/20 px-3.5 py-2.5 text-[14px] text-white hover:bg-white/10 disabled:opacity-40"
          >
            {isPlaying ? "■ Stop" : "▶ Preview"}
          </button>
        )}
        {isOpening && openingNode && (
          <div className="w-full cursor-default" onClick={(e) => e.stopPropagation()}>
            {openingNode}
          </div>
        )}
        {onUseChoice && choices.length === 0 && noChoiceNote && (
          <div data-testid="coach-no-choice" className="text-[13px] text-coach-mute">
            {noChoiceNote}
          </div>
        )}
        <OtherChoices
          choices={choices}
          disabled={videoChanged}
          playing={playingChoiceIdx}
          onPlay={onPlayChoice}
          onUse={(c) => {
            onUseChoice?.(c);
          }}
          onEdit={onEditChoice}
          part={name}
          judged={judged}
          {...(addedChoices && onToggleChoice ? {
            added: addedChoices,
            onToggle: onToggleChoice,
          } : {})}
        />
      </div>
    </div>
  );
}
