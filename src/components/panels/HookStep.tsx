"use client";
import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useRecap, canSuggestHook } from "@/lib/recap/recapStore";
import { openingId, SHOT_CHOICES } from "@/lib/recap/hook";
import { setAt, type PerformerSet } from "@/lib/recap/performers";
import type { Laugh } from "@/lib/recap/findLaughs";
import type { Cue } from "@/lib/recap/trailerRanges";

export interface HookStepProps {
  laughs: Laugh[];
  sets: PerformerSet[];
  cues: Cue[];
}

function rankOf(laughs: Laugh[], id: string | null): number {
  if (!id) return 0;
  const index = laughs.findIndex((laugh) => laugh.id === id);
  return index < 0 ? 0 : index + 1;
}

export function HookStep({ laughs, sets, cues }: HookStepProps) {
  const {
    kept,
    opensWith,
    setOpensWith,
    hookWords,
    setHookWords,
    shotSeconds,
    setShotSeconds,
    suggestion,
    suggesting,
    suggestError,
    suggestHook,
    opener,
    names,
    titles,
  } = useRecap();
  const [open, setOpen] = useState(false);

  // The panel only gets here after the user pressed Find, so this is already the browser.
  const desktop = typeof window !== "undefined" && canSuggestHook();
  const hasCues = cues.length > 0;

  const opening = openingId(laughs, kept, opensWith);
  const openRank = rankOf(laughs, opening);
  const openLaugh = openRank > 0 ? laughs[openRank - 1] : null;
  const openSet = openLaugh ? setAt(sets, openLaugh.start) : -1;
  const openPerformer = openLaugh && openSet >= 0 ? (names[openSet] ?? sets[openSet].name) : "";
  const openTitle = openLaugh ? titles[openLaugh.id] || openPerformer || "Laugh" : "";

  // Short enough to fit the button: a cut-off summary says nothing.
  const shotText = shotSeconds === 0 ? "no shot" : `${shotSeconds} s shot`;
  const summary = `#${openRank || 1} first · ${shotText}${hookWords.trim() ? " · words" : ""}`;

  const suggestedRank = suggestion ? rankOf(laughs, suggestion.openId) : 0;
  const suggestedLaugh =
    suggestion && suggestion.openId && suggestedRank > 0 && kept.includes(suggestion.openId)
      ? laughs[suggestedRank - 1]
      : null;

  return (
    <div className="flex min-h-0 flex-col gap-2" data-recap-hook>
      <button
        type="button"
        data-recap-hook-toggle
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex h-[40px] w-full shrink-0 items-center justify-between gap-2 rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] font-semibold text-white"
      >
        <span className="min-w-0 flex-1 truncate text-left">Hook: {summary}</span>
        {open ? <ChevronUp size={16} className="shrink-0" /> : <ChevronDown size={16} className="shrink-0" />}
      </button>

      {open && (
        <div className="min-h-0 space-y-3 overflow-y-auto rounded-[10px] border border-sys-gray4 bg-sys-gray5/60 p-3">
          <div className="space-y-1">
            <p className="text-[15px] text-white">
              Opens with <span className="font-semibold">#{openRank || 1} — {openTitle || "Laugh"}</span>
            </p>
            <p className="text-[14px] text-label-2">Change it with “Open with this” on a card.</p>
          </div>

          <div className="space-y-1.5">
            <p className="text-[15px] font-semibold text-white">Venue shot at the start</p>
            <div className="grid grid-cols-4 gap-2">
              {SHOT_CHOICES.map((value) => (
                <Button
                  key={value}
                  variant={shotSeconds === value ? "primary" : "secondary"}
                  size="bar"
                  className="w-full !px-1"
                  data-recap-shot={String(value)}
                  aria-pressed={shotSeconds === value}
                  onClick={() => setShotSeconds(value)}
                >
                  {value === 0 ? "Off" : `${value} s`}
                </Button>
              ))}
            </div>
            {!opener && <p className="text-[14px] text-label-2">Add one under Closing line and opening shot.</p>}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="recap-hook-words" className="block text-[15px] font-semibold text-white">
              Words on screen at the start
            </label>
            <input
              id="recap-hook-words"
              type="text"
              data-recap-hook-words
              placeholder="Optional"
              value={hookWords}
              onChange={(e) => setHookWords(e.target.value)}
              className="h-[40px] w-full rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 text-[15px] text-white placeholder:text-label-2"
            />
            {desktop && (
              <>
                <Button
                  variant="outline"
                  size="bar"
                  className="w-full"
                  data-recap-hook-suggest
                  onClick={() => void suggestHook()}
                  disabled={suggesting || !hasCues}
                >
                  {suggesting ? "Asking…" : "Suggest with DeepSeek"}
                </Button>
                <p className="text-[14px] text-label-2">Sends the words of your added moments to DeepSeek.</p>
                {!hasCues && <p className="text-[14px] text-label-2">Add captions in Subtitles first.</p>}
              </>
            )}
            {suggestError && <p className="rf-read-note rf-error">{suggestError}</p>}
          </div>

          {suggestion && (
            <div className="space-y-2" data-recap-hook-suggestions>
              {suggestion.lines.map((line) => (
                <Button
                  key={line}
                  variant="outline"
                  size="bar"
                  className="!h-auto min-h-[40px] w-full py-2"
                  data-recap-hook-line
                  onClick={() => setHookWords(line)}
                >
                  <span className="w-full min-w-0 whitespace-normal break-words text-[15px]">{line}</span>
                </Button>
              ))}
              {suggestedLaugh && (
                <div className="space-y-1.5">
                  <p className="text-[15px] text-white">
                    Suggested opening: #{suggestedRank}
                    {suggestion.why ? ` — ${suggestion.why}` : ""}
                  </p>
                  <Button
                    variant="secondary"
                    size="bar"
                    className="w-full"
                    data-recap-hook-use-open
                    onClick={() => setOpensWith(suggestedLaugh.id)}
                  >
                    Open with that one
                  </Button>
                </div>
              )}
              <p className="text-[14px] text-label-2">
                Suggested by {suggestion.by === "Mac Studio" ? "the Mac Studio" : "DeepSeek"}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
