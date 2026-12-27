"use client";
import type { FontKey } from "@/lib/models/project";
import type { ClipLayout } from "@/lib/models/timeline";
import type { BurnedBannerReading } from "@/lib/banners/readBurnedBanner";
import type { BannerOverlaySpec } from "@/lib/banners/bannerOverlays";
import { applyLookToDraft, type BannerDraft } from "@/lib/banners/bannerDraft";
import { FONT_KEYS, FONT_LABELS } from "@/lib/captions/fonts";
import { Button } from "@/components/ui/Button";
import { Field, textareaClass } from "@/components/ui/Field";
import { Select } from "@/components/ui/Select";
import { Slider } from "@/components/ui/Slider";
import { calmSecondary } from "@/components/ui/Calm";
import { BannerLivePreview } from "./BannerLivePreview";
import { BannerLookPicker, BannerColorDots } from "./BannerLookPicker";
import { BannerTimingSlider } from "./BannerTimingSlider";

interface EditBannerFormProps {
  reading: BurnedBannerReading;
  draft: BannerDraft;
  onDraft: (next: BannerDraft) => void;
  videoUrl: string | null;
  stillFrame: string | null;
  spec: BannerOverlaySpec;
  showAfter: boolean;
  onShowAfter: (v: boolean) => void;
  playing: boolean;
  onPlaying: (v: boolean) => void;
  playTime: number;
  onPlayTime: (t: number) => void;
  layout: ClipLayout | null;
  minTime: number;
  maxTime: number;
  applying: boolean;
  error: string | null;
  onBack: () => void;
  onApply: () => void;
}

const primaryButton =
  "flex min-h-[44px] items-center justify-center rounded-[10px] bg-white px-4 text-[15px] font-semibold text-black disabled:opacity-40";

export function EditBannerForm({
  reading,
  draft,
  onDraft,
  videoUrl,
  stillFrame,
  spec,
  showAfter,
  onShowAfter,
  playing,
  onPlaying,
  playTime,
  onPlayTime,
  layout,
  minTime,
  maxTime,
  applying,
  error,
  onBack,
  onApply,
}: EditBannerFormProps) {
  const needsCheck = reading.confidence < 75 || draft.text.trim().length === 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="max-h-[68vh] space-y-3 overflow-y-auto pr-1">
        {reading.isNoisyBg && (
          <div
            data-banner-noisy-warn
            role="alert"
            className="rounded-lg border border-sys-orange/40 bg-sys-orange/10 p-3 text-[13px] text-amber-200"
          >
            This looks like text over a moving picture (not a plain bar or solid box). Hiding it will leave a flat colour patch.
          </div>
        )}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
          <div className="flex justify-center md:justify-start">
            <BannerLivePreview
              videoUrl={videoUrl}
              stillFrame={stillFrame}
              spec={spec}
              showAfter={showAfter}
              onToggleAfter={onShowAfter}
              playing={playing}
              layout={layout}
              onPlayTime={onPlayTime}
            />
          </div>
          <div className="space-y-3">
            <BannerLookPicker
              activeLook={draft.lookId}
              detectedBoxColor={reading.boxColor}
              onSelect={(id) => onDraft(applyLookToDraft(draft, id, reading))}
            />
            <Field
              label="Words on banner"
              right={
                needsCheck ? (
                  <span className="font-semibold text-amber-300">Check the words</span>
                ) : undefined
              }
            >
              <textarea
                data-banner-text
                rows={2}
                className={textareaClass}
                value={draft.text}
                onChange={(e) => onDraft({ ...draft, text: e.target.value })}
                placeholder="Type the words for the banner"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <div data-banner-font>
                <Field label="Font">
                  <Select
                    value={draft.fontFamily}
                    onChange={(e) => onDraft({ ...draft, fontFamily: e.target.value as FontKey })}
                  >
                    {FONT_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {FONT_LABELS[key]}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div data-banner-size>
                <Slider
                  label="Size"
                  min={0.02}
                  max={0.075}
                  step={0.002}
                  value={draft.fontSize}
                  onChange={(v) => onDraft({ ...draft, fontSize: Number(v.toFixed(3)) })}
                  format={(v) => v.toFixed(3)}
                />
              </div>
            </div>
            <BannerColorDots
              hasBox={draft.hasBox}
              boxColor={draft.boxColor}
              textColor={draft.textColor}
              onBoxColor={(boxColor) => onDraft({ ...draft, boxColor })}
              onTextColor={(textColor) => onDraft({ ...draft, textColor })}
            />
          </div>
        </div>
        <BannerTimingSlider
          start={draft.start}
          end={draft.end}
          minTime={minTime}
          maxTime={maxTime}
          playing={playing}
          playTime={playTime}
          onTogglePlay={() => onPlaying(!playing)}
          onChange={(start, end) => onDraft({ ...draft, start, end })}
        />
        {error && (
          <p role="alert" className="text-[13px] text-sys-red">
            {error}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
        <Button type="button" className={calmSecondary} onClick={onBack} disabled={applying}>
          Draw box again
        </Button>
        <button
          type="button"
          className={primaryButton}
          data-banner-apply
          onClick={onApply}
          disabled={applying || draft.text.trim().length === 0}
        >
          {applying ? "Saving…" : "Save banner"}
        </button>
      </div>
    </div>
  );
}
