"use client";
import type { BurnedBannerReading } from "@/lib/banners/readBurnedBanner";
import { formatTime } from "@/lib/utils/time";
import { Button } from "@/components/ui/Button";
import { Field, textareaClass } from "@/components/ui/Field";
import { ColorInput } from "@/components/ui/ColorInput";
import { NumberInput } from "@/components/ui/NumberInput";
import { Toggle } from "@/components/ui/Toggle";
import { calmPrimary, calmSecondary } from "@/components/ui/Calm";

interface EditBannerFormProps {
  reading: BurnedBannerReading;
  text: string;
  onText: (v: string) => void;
  boxColor: string;
  onBoxColor: (v: string) => void;
  hasBox: boolean;
  onHasBox: (v: boolean) => void;
  textColor: string;
  onTextColor: (v: string) => void;
  coverColor: string;
  onCoverColor: (v: string) => void;
  start: number;
  onStart: (v: number) => void;
  end: number;
  onEnd: (v: number) => void;
  minTime: number;
  maxTime: number;
  applying: boolean;
  error: string | null;
  onBack: () => void;
  onApply: () => void;
}

export function EditBannerForm({
  reading,
  text,
  onText,
  boxColor,
  onBoxColor,
  hasBox,
  onHasBox,
  textColor,
  onTextColor,
  coverColor,
  onCoverColor,
  start,
  onStart,
  end,
  onEnd,
  minTime,
  maxTime,
  applying,
  error,
  onBack,
  onApply,
}: EditBannerFormProps) {
  return (
    <div className="space-y-4">
      {reading.isNoisyBg && (
        <div
          data-banner-noisy-warn
          role="alert"
          className="rounded-lg border border-sys-orange/40 bg-sys-orange/10 p-3 text-[13px] text-amber-200"
        >
          This looks like text over a moving picture (not a plain bar or solid box). Hiding it will leave a flat colour patch.
        </div>
      )}
      <Field
        label="Words on banner"
        right={reading.confidence > 0 ? `${Math.round(reading.confidence)}% match` : "Check words"}
      >
        <textarea
          data-banner-text
          rows={3}
          className={textareaClass}
          value={text}
          onChange={(e) => onText(e.target.value)}
          placeholder="Type the words for the banner"
        />
      </Field>
      <div className="space-y-2">
        <Toggle label="Keep coloured box behind words" checked={hasBox} onChange={onHasBox} />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {hasBox && <ColorInput label="Box" value={boxColor} onChange={onBoxColor} />}
          <ColorInput label="Text" value={textColor} onChange={onTextColor} />
          <ColorInput label="Cover patch" value={coverColor} onChange={onCoverColor} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start (s)">
          <NumberInput
            value={start}
            onCommit={(v) => onStart(Math.max(minTime, Math.min(end - 0.2, v)))}
            min={minTime}
            max={maxTime}
            step={0.05}
            decimals={2}
          />
        </Field>
        <Field label="End (s)" right={`${formatTime(start)} – ${formatTime(end)}`}>
          <NumberInput
            value={end}
            onCommit={(v) => onEnd(Math.min(maxTime, Math.max(start + 0.2, v)))}
            min={minTime}
            max={maxTime}
            step={0.05}
            decimals={2}
          />
        </Field>
      </div>
      {error && <p role="alert" className="text-[13px] text-sys-red">{error}</p>}
      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="button" className={calmSecondary} onClick={onBack} disabled={applying}>
          Back
        </Button>
        <button
          type="button"
          className={calmPrimary}
          data-banner-apply
          onClick={onApply}
          disabled={applying || text.trim().length === 0}
        >
          {applying ? "Replacing…" : "Replace banner"}
        </button>
      </div>
    </div>
  );
}
