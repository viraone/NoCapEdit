"use client";

import type { PickPieceBlockProps } from "./PickPieceBlock";
import { partRoleSentence } from "@/lib/coach/popupLayout";
import { sameWords } from "@/lib/coach/reference";
import { wordSwaps } from "@/lib/coach/captionFix";
import { RuleBox } from "./RuleWarning";
import { OtherChoices } from "@/components/chat/OtherChoices";

export function CoachPiecePopupBody(props: PickPieceBlockProps) {
  const {
    piece,
    name,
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
  } = props;

  const rawWords = piece.words || "";
  const role = partRoleSentence(name);

  return (
    <div data-testid="coach-piece" className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row items-start gap-3.5 rounded-xl border border-white/10 bg-[#242426] p-3.5">
        <button
          type="button"
          data-testid="coach-piece-play"
          aria-label={isPlaying ? "Stop playing this part" : "Play this part"}
          title="Hear this part"
          disabled={!canPlay}
          onClick={(e) => {
            e.stopPropagation();
            onPlay();
          }}
          className="h-10 w-10 min-h-[32px] min-w-[32px] shrink-0 rounded-full bg-sys-blue text-white text-sm flex items-center justify-center hover:bg-sys-blue/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white disabled:opacity-40"
        >
          {isPlaying ? "\u25a0" : "\u25b6"}
        </button>
        <div className="min-w-0 flex-1 flex flex-col gap-1">
          <div className="text-[16px] font-medium leading-snug text-white">
            &ldquo;{rawWords}&rdquo;
          </div>
          {role && (
            <div data-testid="coach-piece-role" className="text-[13px] text-coach-mute">
              {role}
            </div>
          )}
          {piece.closest && (
            <div data-testid="coach-closest-only" className="text-[12px] text-coach-mute">
              Closest only: it {piece.closest}.
            </div>
          )}
          {reference && !isOpening && (
            <div data-testid="coach-heard" className="text-[13px] text-coach-mute">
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
          {reference && onFixCaption && !videoChanged && (() => {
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
                className="self-start min-h-[32px] rounded-lg border border-white/25 px-3.5 py-2 text-[13px] text-white mt-1"
              >
                Fix caption: {swaps.map((s) => `${s.from} → ${s.to}`).join(", ")}
              </button>
            );
          })()}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {reference && (
            <button
              type="button"
              data-testid="coach-sounds-good"
              aria-pressed={reference.ok}
              title={isOpening ? "Press it and the coach remembers this line for your next videos." : "I like this line"}
              onClick={(e) => {
                e.stopPropagation();
                if (!reference.ok && broken.length > 0) {
                  onSetBoxOpen(true);
                } else {
                  onToggleOk?.();
                }
              }}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[13px] font-medium flex items-center gap-1.5 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue ${
                reference.ok ? "border-sys-green/50 bg-sys-green/15 text-sys-green" : "border-white/15 text-white/85"
              }`}
            >
              {reference.ok ? "\u2665 Liked" : "\u2661 I like this line"}
            </button>
          )}
          <button
            type="button"
            data-testid="coach-piece-edit"
            title="Change where this part starts and ends"
            disabled={!canPlay}
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/15 text-[13px] font-medium text-white/85 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sys-blue disabled:opacity-40"
          >
            Edit
          </button>
          {done && (
            <button
              type="button"
              data-testid="coach-piece-preview"
              disabled={!canPlay}
              onClick={(e) => {
                e.stopPropagation();
                onPlay();
              }}
              className="min-h-[32px] px-2.5 py-1 rounded-lg border border-white/20 text-[13px] text-white hover:bg-white/10 disabled:opacity-40"
            >
              {isPlaying ? "\u25a0 Stop" : "\u25b6 Preview"}
            </button>
          )}
        </div>
      </div>
      {reference && boxOpen && broken.length > 0 && (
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
      {isOpening && openingNode && (
        <div className="w-full" onClick={(e) => e.stopPropagation()}>
          {openingNode}
        </div>
      )}
      {onUseChoice && choices.length === 0 && noChoiceNote && (
        <div data-testid="coach-no-choice" className="text-[13px] text-coach-mute">
          {noChoiceNote}
        </div>
      )}
      <OtherChoices
        layout="popup"
        choices={choices}
        disabled={videoChanged}
        playing={playingChoiceIdx}
        onPlay={onPlayChoice}
        onUse={(c) => onUseChoice?.(c)}
        onEdit={onEditChoice}
        part={name}
        judged={judged}
        {...(addedChoices && onToggleChoice ? { added: addedChoices, onToggle: onToggleChoice } : {})}
      />
    </div>
  );
}
