"use client";
import { useState, useEffect, useRef } from "react";
import { ChevronDown, ChevronUp, Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useRecap, canSuggestHook } from "@/lib/recap/recapStore";
import { SHOT_CHOICES } from "@/lib/recap/hook";
import { currentOrder } from "@/lib/recap/order";
import { type PerformerSet } from "@/lib/recap/performers";
import type { Laugh } from "@/lib/recap/findLaughs";
import type { Cue } from "@/lib/recap/trailerRanges";
import { OpeningPhotos } from "./PhotoBoxes";
import { FileButton } from "./FileButton";
import { LookPicker } from "./LookPicker";
import { useSharedKey } from "@/components/ai/useSharedKey";
import { companyById } from "@/lib/ai/keyProviders";
import { AiKeyNote } from "@/components/ai/AiKeyNote";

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

export function HookStep({ laughs, cues }: HookStepProps) {
  const {
    kept,
    opensWith,
    order,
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
  } = useRecap();
  const photoCount = useRecap((s) => s.photos.length);
  const styleId = useRecap((s) => s.polish.titleStyle);
  const photosFirst = useRecap((s) => s.polish.photosFirst);
  const setPolish = useRecap((s) => s.setPolish);
  const { website, saved } = useSharedKey();
  const name = saved ? companyById(saved.company)?.name ?? saved.company : "DeepSeek";
  const who = website ? name : "DeepSeek";
  const needsKey = website && !saved;
  const [open, setOpen] = useState(false);
  const answerRef = useRef<HTMLDivElement>(null);
  // The answer can land below what is on screen: bring it into view.
  useEffect(() => {
    if (open && (suggestion || suggestError)) answerRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open, suggestion, suggestError]);

  useEffect(() => {
    void useRecap.getState().loadPhotos();
  }, []);

  useEffect(() => {
    if (website) useRecap.setState({ suggestError: null });
  }, [saved?.company, saved?.key, website]);

  // The panel only gets here after the user pressed Find, so this is already the browser.
  const desktop = typeof window !== "undefined" && canSuggestHook();
  const hasCues = cues.length > 0;

  const words = hookWords.trim();
  const venuePart = shotSeconds === 0 ? "No venue shot" : `Venue shot ${shotSeconds} s`;
  const photoPart = photoCount ? `${photoCount} photo${photoCount === 1 ? "" : "s"}` : "";
  const openingParts = photosFirst && photoPart ? [photoPart, venuePart] : [venuePart, photoPart].filter(Boolean);
  const summary = `${openingParts.join(" · ")} · ${words ? `Says: “${words}”` : "No words"}`;

  const suggestedRank = suggestion ? rankOf(laughs, suggestion.openId) : 0;
  const suggestedLaugh =
    suggestion && suggestion.openId && suggestedRank > 0 && kept.includes(suggestion.openId)
      ? laughs[suggestedRank - 1]
      : null;

  return (
    <div className="flex flex-col gap-2" data-recap-hook>
      <button
        type="button"
        data-recap-hook-toggle
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full shrink-0 items-center gap-3 rounded-[10px] border border-sys-gray4 bg-sys-gray5 px-3 py-2 text-left text-white"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold">Opening: the first seconds</span>
          <span className="block break-words text-[14px] text-label-2">{summary}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[14px] font-semibold text-sys-blue">
          {open ? "Close" : "Change"}
          {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </span>
      </button>

      {open && (
        <div className="space-y-3 rounded-[10px] border border-sys-gray4 bg-sys-gray5/60 p-3">
          <p className="text-[14px] text-label-2">Your moments play after this, in the order of your list.</p>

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
            <FileButton label={opener ? "Replace venue video" : "Choose venue video"} accept="video/*" data-recap-opener-file aria-label="Opening shot video" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void useRecap.getState().addOpener(f, "0:00", 3.5); }} />
          </div>

          <OpeningPhotos />

          {photoCount > 0 && shotSeconds > 0 && opener && (
            <div className="space-y-1.5" data-recap-first>
              <p className="text-[15px] font-semibold text-white">Plays first</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant={photosFirst ? "secondary" : "primary"} size="bar" className="w-full !px-1" aria-pressed={!photosFirst} data-recap-first-video onClick={() => setPolish({ photosFirst: false })}>Venue video</Button>
                <Button variant={photosFirst ? "primary" : "secondary"} size="bar" className="w-full !px-1" aria-pressed={photosFirst} data-recap-first-photos onClick={() => setPolish({ photosFirst: true })}>{photoCount > 1 ? "Photos" : "Photo"}</Button>
              </div>
            </div>
          )}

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
            <div className="space-y-1.5 pt-1" data-recap-title-styles>
              <LookPicker value={styleId} onPick={(id) => setPolish({ titleStyle: id })} attr="data-recap-title-style" />
            </div>
            {desktop && (
              needsKey ? (
                <AiKeyNote />
              ) : (
                <>
                  <Button
                    variant="outline"
                    size="bar"
                    className="w-full"
                    data-recap-hook-suggest
                    onClick={() => void suggestHook()}
                    disabled={suggesting || !hasCues}
                  >
                    {suggesting ? `Asking ${who}… a few seconds` : `Suggest with ${who}`}
                  </Button>
                  <div ref={answerRef} aria-live="polite" className="space-y-2">
                    {suggestError && <p className="rf-read-note rf-error">{suggestError}</p>}
                    {suggestion && (
                      <div className="space-y-2" data-recap-hook-suggestions>
                        <p className="flex items-center gap-2 text-[15px] font-semibold text-white" data-recap-hook-status>
                          <Check size={16} className="shrink-0" />
                          {website ? suggestion.by : (suggestion.by === "Mac Studio" ? "The Mac Studio" : "DeepSeek")} suggested {suggestion.lines.length} {suggestion.lines.length === 1 ? "line" : "lines"}. Tap one to use it.
                        </p>
                        {suggestion.lines.map((line) => (
                          <Button
                            key={line}
                            variant={words === line ? "primary" : "outline"}
                            size="bar"
                            className="!h-auto min-h-[40px] w-full py-2"
                            data-recap-hook-line
                            aria-pressed={words === line}
                            onClick={() => setHookWords(line)}
                          >
                            {words === line && <Check size={16} className="shrink-0" />}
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
                              {currentOrder(order, laughs, kept, opensWith)[0] === suggestedLaugh.id ? "✓ That moment plays first" : "Put that moment first"}
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-[14px] text-label-2">Sends the words of your added moments to {who}.</p>
                  {!hasCues && <p className="text-[14px] text-label-2">Add captions in Subtitles first.</p>}
                </>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
